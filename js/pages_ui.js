import {
  exportBackupData,
  importBackupData,
  prefetchQuizResources,
  subscribeEngineStatus,
} from "./api.js?v=401a631dec";
import {
  exportPlaygroundBackupState,
  restorePlaygroundBackupState,
} from "./playground_shared.js?v=401a631dec";
import { clearChildren, el, triggerBrowserDownload } from "./utils.js?v=401a631dec";

const SW_VERSION = "401a631dec-f28c0ad30177";
let prefetchTimer = null;

export function scheduleStaticPrefetch(getConfig, isPinyinEnabledFn, { delayMs = 200 } = {}) {
  if (typeof setTimeout !== "function") return;
  if (prefetchTimer !== null) {
    clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }
  prefetchTimer = setTimeout(() => {
    prefetchTimer = null;
    const cfg = typeof getConfig === "function" ? getConfig() : null;
    if (!cfg) return;
    const olympiadEnabled = cfg.subject === "math" || cfg.subject === "all";
    prefetchQuizResources({
      grade: cfg.grade,
      subject: cfg.subject,
      olympiad_ratio: olympiadEnabled ? cfg.olympiad_ratio : 0,
      includePinyin: typeof isPinyinEnabledFn === "function" ? Boolean(isPinyinEnabledFn()) : false,
    }).catch(() => {});
  }, delayMs);
}

export function registerStaticServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }
  if (typeof window !== "undefined" && window.location?.protocol === "file:") {
    return;
  }
  const suffix = SW_VERSION.startsWith("__") ? "" : `?v=${SW_VERSION}`;
  navigator.serviceWorker.register(`./sw.js${suffix}`).catch(() => {});
}

export function mountStaticEngineStatusBanner(mainContainer) {
  registerStaticServiceWorker();
  const parent = mainContainer?.parentElement;
  if (!parent || typeof document === "undefined") {
    return () => {};
  }

  let banner = document.getElementById("static-engine-banner");
  if (!banner) {
    banner = el("div", {
      id: "static-engine-banner",
      className: "engine-status-bar is-hidden",
      role: "status",
      "aria-live": "polite",
    });
    parent.insertBefore(banner, mainContainer);
  }

  return subscribeEngineStatus((status) => {
    clearChildren(banner);
    if (status.storageWarning) {
      banner.className = "engine-status-bar is-warn";
      banner.appendChild(
        el("span", {
          text: "💡 当前浏览器限制了本地存储，本次刷题记录仅保留在当前页面；如需长期保存请在成就统计页导出备份。",
        }),
      );
      return;
    }

    banner.className = "engine-status-bar is-hidden";
  });
}

export function mountBackupCard(statsWrap, { onImported } = {}) {
  if (!statsWrap) return;

  const statusText = el("p", { className: "backup-status-note" });
  const fileInput = el("input", {
    type: "file",
    accept: ".json,application/json",
    className: "is-hidden",
    "aria-label": "选择备份 JSON 文件",
  });

  const exportBtn = el("button", {
    type: "button",
    className: "btn btn-secondary",
    text: "⬇️ 导出学习记录 JSON",
  });

  const importBtn = el("button", {
    type: "button",
    className: "btn btn-ghost",
    text: "⬆️ 导入恢复备份",
  });

  exportBtn.addEventListener("click", async () => {
    exportBtn.disabled = true;
    statusText.textContent = "";
    try {
      const jsonText = await exportBackupData();
      let combinedText = jsonText;
      try {
        const parsed = JSON.parse(jsonText);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          parsed.playground_stats = exportPlaygroundBackupState();
          combinedText = JSON.stringify(parsed, null, 2);
        }
      } catch {
        // Keep base JSON if parsing unexpectedly fails.
      }
      const blob = new Blob([combinedText], { type: "application/json;charset=utf-8" });
      triggerBrowserDownload(blob, "primary-quiz-backup.json");
      statusText.textContent = "✅ 已导出备份文件 primary-quiz-backup.json，请妥善保存。";
    } catch (err) {
      statusText.textContent = `⚠️ ${err?.message || "导出备份失败，请稍后重试。"}`;
    } finally {
      exportBtn.disabled = false;
    }
  });

  importBtn.addEventListener("click", () => {
    fileInput.value = "";
    fileInput.click();
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    importBtn.disabled = true;
    statusText.textContent = "⏳ 正在校验并恢复备份记录…";
    try {
      const rawText = await file.text();
      await importBackupData(rawText);
      try {
        const parsed = JSON.parse(rawText);
        if (parsed?.playground_stats) {
          restorePlaygroundBackupState(parsed.playground_stats);
        }
      } catch {
        // Base backup already validated and restored.
      }
      statusText.textContent = "✅ 学习记录已恢复，正在刷新页面数据…";
      onImported?.();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("primary-quiz:state-imported"));
      }
    } catch (err) {
      statusText.textContent = `⚠️ ${err?.message || "导入失败，请确认选择了正确的备份 JSON 文件。"}`;
    } finally {
      importBtn.disabled = false;
    }
  });

  statsWrap.appendChild(
    el("div", { className: "card stats-section-card backup-card" }, [
      el("h2", { text: "💾 学习记录备份与恢复（浏览器本地版）" }),
      el("p", {
        className: "backup-desc",
        text: "纯静态网页版默认将星星、勋章与错题本保存在当前浏览器缓存中；更换手机/平板或清理浏览器缓存前，建议导出备份文件。",
      }),
      el("div", { className: "backup-actions" }, [exportBtn, importBtn, fileInput]),
      statusText,
    ]),
  );
}
