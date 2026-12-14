export const STATIC_STATE_STORAGE_KEY = "primary_quiz_static_state_v1";
const STATIC_MANIFEST_VERSION = "eb6bcb722ad0";

function defaultAppBaseUrl() {
  if (typeof window !== "undefined" && window.location?.href) {
    return new URL("./", window.location.href).href;
  }
  return "./";
}

function readStoredState(storage) {
  if (!storage || typeof storage.getItem !== "function") {
    return { stateJson: "", storageWarning: true };
  }
  try {
    const raw = storage.getItem(STATIC_STATE_STORAGE_KEY);
    return { stateJson: typeof raw === "string" ? raw : "", storageWarning: false };
  } catch {
    return { stateJson: "", storageWarning: true };
  }
}

function writeStoredState(storage, stateJson) {
  if (!storage || typeof storage.setItem !== "function") {
    return false;
  }
  try {
    storage.setItem(STATIC_STATE_STORAGE_KEY, String(stateJson));
    return true;
  } catch {
    return false;
  }
}

export function createPyodideBridge({
  WorkerCtor = typeof Worker === "function" ? Worker : null,
  storage = typeof globalThis.localStorage !== "undefined" ? globalThis.localStorage : null,
  appBaseUrl = defaultAppBaseUrl(),
} = {}) {
  let worker = null;
  let initialized = false;
  let warmed = false;
  let warmScheduled = false;
  let nextReqId = 1;
  let queueTail = Promise.resolve();
  let inMemoryBackup = "";
  const pending = new Map();
  const statusListeners = new Set();

  const initialRead = readStoredState(storage);
  inMemoryBackup = initialRead.stateJson;

  let status = {
    stage: "idle",
    message: "",
    storageWarning: initialRead.storageWarning,
  };

  function emitStatus(patch) {
    status = { ...status, ...patch };
    for (const listener of [...statusListeners]) {
      try {
        listener({ ...status });
      } catch {
        // Keep notifying remaining listeners.
      }
    }
  }

  function rejectAllPending(err) {
    for (const entry of pending.values()) {
      entry.reject(err);
    }
    pending.clear();
  }

  function resetWorker() {
    if (worker) {
      try {
        worker.terminate();
      } catch {
        // Ignore terminate error.
      }
      worker = null;
    }
    initialized = false;
    warmed = false;
    warmScheduled = false;
  }

  function ensureWorker() {
    if (worker) return worker;
    if (typeof WorkerCtor !== "function") {
      throw new Error("当前浏览器不支持 Web Worker，无法启动离线引擎。");
    }
    const workerUrl = new URL("./js/pyodide_worker.js?v=6a2b3d2f30", appBaseUrl).href;
    const instance = new WorkerCtor(workerUrl);

    instance.onmessage = (event) => {
      const msg = event?.data || {};
      if (msg.type === "status") {
        emitStatus({
          stage: msg.stage || status.stage,
          message: msg.message || "",
        });
        return;
      }
      if (!msg.id || !pending.has(msg.id)) return;
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.ok) {
        resolve(msg);
      } else {
        reject(new Error(msg.error || "离线引擎调用失败"));
      }
    };

    instance.onerror = (err) => {
      const message = err?.message || "离线引擎线程发生异常";
      emitStatus({ stage: "error", message });
      rejectAllPending(new Error(message));
      resetWorker();
    };

    worker = instance;
    return worker;
  }

  function postAndAwait(payload) {
    const target = ensureWorker();
    const id = nextReqId;
    nextReqId += 1;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      target.postMessage({ ...payload, id });
    });
  }

  async function ensureInitializedUnlocked() {
    if (initialized && worker) return;
    emitStatus({ stage: "loading", message: "正在初始化离线出题引擎…" });
    const latest = readStoredState(storage);
    if (!latest.storageWarning && latest.stateJson) {
      inMemoryBackup = latest.stateJson;
    }
    const baseHref = new URL("./", appBaseUrl).href;
    const pyBaseUrl = new URL("./py/", baseHref).href;
    try {
      const versionParam = STATIC_MANIFEST_VERSION.startsWith("__") ? "" : STATIC_MANIFEST_VERSION;
      await postAndAwait({
        type: "init",
        appBaseUrl: baseHref,
        pyBaseUrl,
        pyManifestVersion: versionParam,
        stateJson: inMemoryBackup,
      });
      initialized = true;
      emitStatus({ stage: "ready", message: "" });
    } catch (err) {
      resetWorker();
      emitStatus({
        stage: "error",
        message: err?.message || "离线引擎加载失败，请检查网络连接后重试。",
      });
      throw err;
    }
  }

  function runExclusive(fn) {
    const next = queueTail.then(fn, fn);
    queueTail = next.catch(() => {});
    return next;
  }

  function persistStateSnapshot(stateJson) {
    if (typeof stateJson !== "string") return;
    inMemoryBackup = stateJson;
    const saved = writeStoredState(storage, stateJson);
    if (!saved && !status.storageWarning) {
      emitStatus({ storageWarning: true });
    }
  }

  return {
    getEngineStatus() {
      return { ...status };
    },

    subscribeEngineStatus(listener) {
      if (typeof listener !== "function") {
        return () => {};
      }
      statusListeners.add(listener);
      try {
        listener({ ...status });
      } catch {
        // Ignore initial listener error.
      }
      return () => {
        statusListeners.delete(listener);
      };
    },

    retryEngineLoad() {
      return runExclusive(async () => {
        resetWorker();
        await ensureInitializedUnlocked();
        return true;
      });
    },

    callApi(method, path, payload = null, queryStr = "") {
      return runExclusive(async () => {
        await ensureInitializedUnlocked();
        const bodyJson = payload ? JSON.stringify(payload) : "";
        const msg = await postAndAwait({
          type: "request",
          method,
          path,
          bodyJson,
          queryStr,
        });
        const resp = msg?.response;
        if (!resp || typeof resp !== "object") {
          throw new Error("离线引擎返回格式异常，请稍后重试。");
        }
        if (resp.state_dirty && typeof resp.state_json === "string") {
          persistStateSnapshot(resp.state_json);
        }
        if (!resp.ok) {
          throw new Error(resp.error || `请求失败（状态码 ${resp.status || 400}）`);
        }
        if (!warmed && !warmScheduled) {
          warmScheduled = true;
          setTimeout(() => {
            if (!initialized || warmed) return;
            runExclusive(async () => {
              if (!initialized || warmed) return;
              await postAndAwait({ type: "warm" });
              warmed = true;
            }).catch(() => {});
          }, 120);
        }
        return resp.data;
      });
    },

    exportBackupData() {
      return runExclusive(async () => {
        await ensureInitializedUnlocked();
        const msg = await postAndAwait({ type: "export_backup" });
        return msg.jsonText;
      });
    },

    importBackupData(rawJson) {
      return runExclusive(async () => {
        await ensureInitializedUnlocked();
        const msg = await postAndAwait({
          type: "import_backup",
          rawJson: typeof rawJson === "string" ? rawJson : "",
        });
        persistStateSnapshot(msg.stateJson);
        return true;
      });
    },
  };
}

let defaultBridge = null;

function getDefaultBridge() {
  if (!defaultBridge) {
    defaultBridge = createPyodideBridge();
  }
  return defaultBridge;
}

export function callApi(method, path, payload = null, queryStr = "") {
  return getDefaultBridge().callApi(method, path, payload, queryStr);
}

export function exportBackupData() {
  return getDefaultBridge().exportBackupData();
}

export function importBackupData(rawJson) {
  return getDefaultBridge().importBackupData(rawJson);
}

export function subscribeEngineStatus(listener) {
  return getDefaultBridge().subscribeEngineStatus(listener);
}

export function getEngineStatus() {
  return getDefaultBridge().getEngineStatus();
}

export function retryEngineLoad() {
  return getDefaultBridge().retryEngineLoad();
}
