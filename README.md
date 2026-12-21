# 小学刷题乐园 · GitHub Pages 纯静态版

本目录是由 `primary-quiz` 自动导出的**纯原生 JavaScript + 分片 JSON 题库**静态发布目录（零 WASM、零第三方 CDN 依赖、`localStorage` 本地持久化），手机与桌面浏览器均可秒开即用。

## 功能说明

- **极速秒开与按需懒加载**：首屏仅加载轻量界面与首页数据；选择年级学科后按需加载对应的 JSON 分片题库，并由 Service Worker 自动缓存以支持离线刷题。
- **全部保留的功能**：五大学科 1–6 年级刷题、人教版课本巩固、奥数拓展、口算专项、可开关识字注音模式、错题本（筛选 / 重练 / 删除）、8 枚勋章与 A4 组卷排版预览。
- **数据保存与备份**：星星、勋章与错题记录保存在当前设备当前浏览器的 `localStorage` 中；可在「🏆 成就统计」页面底部一键导出或导入 JSON 备份，避免清缓存丢进度。
- **PDF 导出方式**：纯静态网页版不包含本机无头浏览器服务，点击「⬇️ 导出 PDF」会自动唤起浏览器的打印窗口，选择「另存为 PDF」即可保存试卷。

## 如何部署到 GitHub Pages

1. 在 GitHub 上新建一个公开仓库（例如 `primary-quiz-pages`）。
2. 在本目录下执行以下命令推送代码（默认主分支建议命名为 `main`）：

```bash
git init -b main
git add .
git commit -m "chore: initial static GitHub Pages release"
git remote add origin https://github.com/<你的用户名>/<仓库名>.git
git push -u origin main
```

3. 打开 GitHub 仓库的 **Settings → Pages**：
   - 既可以直接选择 **Deploy from a branch → `main` / `/ (root)`**；
   - 也可以选择 **GitHub Actions**，利用仓库内附带的 `.github/workflows/pages.yml` 自动发布。
4. 等待约 1 分钟后访问生成的 `https://<你的用户名>.github.io/<仓库名>/` 即可使用。

## 后续同步更新

当原项目新增题目或更新功能后，回到原项目目录执行：

```bash
python scripts/build_pages.py --out ../primary-quiz-pages --clean
```

该脚本会自动保留本目录中的 `.git/`，同步更新所有静态文件与 JSON 分片题库后再次 `git commit` 并 `git push` 即可刷新线上站点。
