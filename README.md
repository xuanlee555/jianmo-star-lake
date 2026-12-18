# 星空湖

星表、银河底图、Three.js 场景与声音制作。

## 使用方法

在仓库根目录用 Python 3.10+ 运行 `python3 restore.py`，恢复 `output/星空湖/data/milkyway_2020_8k.exr`。脚本逐一核对 3 卷及整文件的 SHA-256，清单在 `parts.json`，不会覆盖已有文件。请在可创建硬链接的本地文件系统上操作。

打开 `output/星空湖/星空湖.html`。在 `output/星空湖/` 中使用 Node.js 20+ 运行 `npm ci` 与 `npm run build` 从 `src/` 重建。`scripts/shots.mjs`、`capture.mjs` 等需要 Chrome 和 Playwright，录制还需 FFmpeg。使用 Python 3 和 NumPy 运行 `scripts/make_audio.py` 合成环境声。

原始星表与银河数据在 `data/`，来源见项目内层 README。网页使用处理好的 JPG，重建网页不需要 EXR。`package.json` 中的 `check` 指向原目录没有保留的 `scripts/check.mjs`。

## 归档范围

银河 EXR 分 3 卷，交互页面可直接使用。原 check 脚本缺失。不含视频、渲染帧序列、日志、虚拟环境、已安装的包和可再生缓存。
