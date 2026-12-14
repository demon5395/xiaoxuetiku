/* Classic Web Worker running Pyodide + static_api.py for GitHub Pages. */
"use strict";

const PYODIDE_VERSION = "0.27.4";
const CDN_CANDIDATES = [
  `https://fastly.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`,
  `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`,
];

let pyodide = null;
let staticApiMod = null;

function postStatus(stage, message) {
  self.postMessage({ type: "status", stage, message });
}

async function fetchJson(url) {
  const resp = await fetch(url, { cache: "no-store" });
  if (!resp.ok) {
    throw new Error(`加载配置文件失败（HTTP ${resp.status}）：${url}`);
  }
  return resp.json();
}

async function fetchText(url) {
  const resp = await fetch(url, { cache: "no-store" });
  if (!resp.ok) {
    throw new Error(`加载模块失败（HTTP ${resp.status}）：${url}`);
  }
  return resp.text();
}

async function loadPyodideFromCandidates(candidates) {
  let lastError = null;
  for (const indexURL of candidates) {
    try {
      postStatus("loading", "正在加载离线出题引擎（首次打开约需几秒，请稍候）…");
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

async function mountPythonFiles(pyInstance, pyBaseUrl, files) {
  const batchSize = 8;
  for (let offset = 0; offset < files.length; offset += batchSize) {
    const batch = files.slice(offset, offset + batchSize);
    const loaded = await Promise.all(
      batch.map(async (relPath) => ({
        relPath,
        content: await fetchText(`${pyBaseUrl}${relPath}`),
      })),
    );
    for (const item of loaded) {
      const target = `/app/${item.relPath}`;
      const slashIdx = target.lastIndexOf("/");
      if (slashIdx > 0) {
        pyInstance.FS.mkdirTree(target.slice(0, slashIdx));
      }
      pyInstance.FS.writeFile(target, item.content, { encoding: "utf8" });
    }
  }
}

async function initializeEngine(msg) {
  const manifestUrl = `${msg.pyBaseUrl}py_manifest.json`;
  postStatus("loading", "正在读取离线题库清单…");
  const manifest = await fetchJson(manifestUrl);
  const files = Array.isArray(manifest?.files) ? manifest.files : [];
  if (files.length === 0) {
    throw new Error("py_manifest.json 缺少模块文件列表");
  }

  const candidates = [];
  if (manifest.local_pyodide && msg.appBaseUrl) {
    candidates.push(`${msg.appBaseUrl}vendor/pyodide/`);
  }
  candidates.push(...CDN_CANDIDATES);

  pyodide = await loadPyodideFromCandidates(candidates);
  postStatus("loading", "正在装载五科题库、A4排版与拼音词典…");
  await mountPythonFiles(pyodide, msg.pyBaseUrl, files);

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

    throw new Error(`未知的 Worker 消息类型：${type}`);
  } catch (err) {
    const message = err?.message || String(err || "离线引擎执行失败");
    if (type === "init") {
      postStatus("error", message);
    }
    self.postMessage({ id, ok: false, error: message });
  }
};
