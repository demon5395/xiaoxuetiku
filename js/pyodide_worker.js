/* Classic Web Worker running Pyodide + static_api.py for GitHub Pages. */
"use strict";

const PYODIDE_VERSION = "0.27.4";
const CDN_CANDIDATES = [
  `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`,
  `https://unpkg.com/pyodide@${PYODIDE_VERSION}/`,
  `https://fastly.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`,
];

let pyodide = null;
let staticApiMod = null;

function postStatus(stage, message) {
  self.postMessage({ type: "status", stage, message });
}

async function fetchJson(url, cacheMode = "default") {
  const resp = await fetch(url, { cache: cacheMode });
  if (!resp.ok) {
    throw new Error(`加载配置文件失败（HTTP ${resp.status}）：${url}`);
  }
  return resp.json();
}

async function fetchText(url, cacheMode = "default") {
  const resp = await fetch(url, { cache: cacheMode });
  if (!resp.ok) {
    throw new Error(`加载模块失败（HTTP ${resp.status}）：${url}`);
  }
  return resp.text();
}

async function loadPyodideFromCandidates(candidates) {
  let lastError = null;
  for (const indexURL of candidates) {
    try {
      postStatus("loading", "正在启动离线出题引擎（首次加载后将缓存至本机，下次可秒开）…");
      importScripts(`${indexURL}pyodide.js`);
      if (typeof self.loadPyodide !== "function") {
        throw new Error("loadPyodide 未就绪");
      }
      const instance = await self.loadPyodide({ indexURL });
      return instance;
    } catch (err) {
      lastError = err;
    }
  }
  throw new Error(
    `离线引擎加载失败，请检查网络后重试。（${lastError?.message || "未知错误"}）`,
  );
}

function writeFilesToVfs(pyInstance, entries) {
  for (const [relPath, content] of entries) {
    const target = `/app/${relPath}`;
    const slashIdx = target.lastIndexOf("/");
    if (slashIdx > 0) {
      pyInstance.FS.mkdirTree(target.slice(0, slashIdx));
    }
    pyInstance.FS.writeFile(target, content, { encoding: "utf8" });
  }
}

async function mountPythonFiles(pyInstance, pyBaseUrl, manifest) {
  if (typeof manifest?.bundle === "string" && manifest.bundle) {
    try {
      const bundleUrl = `${pyBaseUrl}${manifest.bundle}`;
      const bundleData = await fetchJson(bundleUrl, "default");
      const filesObj = bundleData?.files;
      if (filesObj && typeof filesObj === "object") {
        writeFilesToVfs(pyInstance, Object.entries(filesObj));
        return;
      }
    } catch {
      // Fall back to individual files if bundle request fails.
    }
  }

  const files = Array.isArray(manifest?.files) ? manifest.files : [];
  const batchSize = 8;
  for (let offset = 0; offset < files.length; offset += batchSize) {
    const batch = files.slice(offset, offset + batchSize);
    const loaded = await Promise.all(
      batch.map(async (relPath) => [
        relPath,
        await fetchText(`${pyBaseUrl}${relPath}`, "default"),
      ]),
    );
    writeFilesToVfs(pyInstance, loaded);
  }
}

async function initializeEngine(msg) {
  const versionSuffix = msg.pyManifestVersion ? `?v=${encodeURIComponent(msg.pyManifestVersion)}` : "";
  const manifestUrl = `${msg.pyBaseUrl}py_manifest.json${versionSuffix}`;
  postStatus("loading", "正在读取离线题库包…");
  const manifest = await fetchJson(manifestUrl, versionSuffix ? "default" : "no-store");
  const files = Array.isArray(manifest?.files) ? manifest.files : [];
  if (files.length === 0 && !manifest?.bundle) {
    throw new Error("py_manifest.json 缺少模块文件列表");
  }

  const candidates = [];
  if (manifest.local_pyodide && msg.appBaseUrl) {
    candidates.push(`${msg.appBaseUrl}vendor/pyodide/`);
  }
  candidates.push(...CDN_CANDIDATES);

  const bundleFetchPromise =
    typeof manifest?.bundle === "string" && manifest.bundle
      ? fetchJson(`${msg.pyBaseUrl}${manifest.bundle}`, "default").catch(() => null)
      : Promise.resolve(null);

  pyodide = await loadPyodideFromCandidates(candidates);
  postStatus("loading", "正在初始化题目引擎…");
  const prefetchedBundle = await bundleFetchPromise;
  if (prefetchedBundle?.files && typeof prefetchedBundle.files === "object") {
    writeFilesToVfs(pyodide, Object.entries(prefetchedBundle.files));
  } else {
    await mountPythonFiles(pyodide, msg.pyBaseUrl, manifest);
  }

  await pyodide.runPythonAsync(
    "import sys\nif '/app' not in sys.path:\n    sys.path.insert(0, '/app')\nimport static_api\n",
  );
  staticApiMod = pyodide.pyimport("static_api");
  staticApiMod.init_app(msg.stateJson || "");
  postStatus("ready", "离线出题引擎已就绪");
}

self.onmessage = async (event) => {
  const msg = event?.data || {};
  const { id, type } = msg;
  if (!id || !type) return;

  try {
    if (type === "init") {
      await initializeEngine(msg);
      self.postMessage({ id, ok: true, data: { initialized: true } });
      return;
    }

    if (!staticApiMod) {
      throw new Error("离线引擎尚未初始化完成");
    }

    if (type === "request") {
      const rawJson = staticApiMod.handle_request_json(
        msg.method || "GET",
        msg.path || "",
        msg.bodyJson || "",
        msg.queryStr || "",
      );
      const response = JSON.parse(String(rawJson));
      self.postMessage({ id, ok: true, response });
      return;
    }

    if (type === "export_backup") {
      const jsonText = String(staticApiMod.export_backup_json());
      self.postMessage({ id, ok: true, jsonText });
      return;
    }

    if (type === "import_backup") {
      const stateJson = String(staticApiMod.import_backup_json(msg.rawJson || ""));
      self.postMessage({ id, ok: true, stateJson });
      return;
    }

    if (type === "warm") {
      if (typeof staticApiMod.warm_modules === "function") {
        staticApiMod.warm_modules();
      }
      self.postMessage({ id, ok: true });
      return;
    }

    throw new Error(`未知的 Worker 消息类型：${type}`);
  } catch (err) {
    const message = err?.message || String(err || "离线引擎执行失败");
    if (type === "init") {
      postStatus("error", message);
    }
    self.postMessage({ id, ok: false, error: message });
  }
};
