# 星空湖

星表、银河底图、Three.js 场景与声音制作。

## 使用方法

在仓库根目录用 Python 3.10+ 运行 `python3 restore.py`，恢复 `output/星空湖/data/milkyway_2020_8k.exr`。脚本逐一核对 3 卷及整文件的 SHA-256，清单在 `parts.json`，不会覆盖已有文件。请在可创建硬链接的本地文件系统上操作。

打开 `output/星空湖/星空湖.html`。保留根目录的 `BSC-LICENSE.txt`，在 `output/星空湖/` 中使用 Node.js 20+ 运行 `npm ci` 与 `npm run build` 从 `src/` 重建。`scripts/shots.mjs`、`capture.mjs` 等需要 Chrome 和 Playwright，录制还需 FFmpeg。使用 Python 3 和 NumPy 运行 `scripts/make_audio.py` 合成环境声。

原工程内层 README 提及的两张主画面 PNG 未随仓附带。原始星表与银河数据在 `data/`，来源见项目内层 README。网页使用处理好的 JPG，重建网页不需要 EXR。`package.json` 中的 `check` 指向原目录没有保留的 `scripts/check.mjs`。

## 归档范围

银河 EXR 分 3 卷，交互页面可直接使用。原 check 脚本缺失。不含视频、渲染帧序列、日志、虚拟环境、已安装的包和可再生缓存。

## 许可与素材

[MIT 许可](LICENSE)适用于本项目的原创代码。分发代码时请保留版权和许可全文。

保留片尾制作署名 **@丙丙大王**。地形与湖面由场景代码生成，页面使用系统字体。合成环境声 WAV、图像和天文数据单独说明，不适用项目根目录的代码许可。

- 银河底图来自 [NASA Scientific Visualization Studio，Deep Star Maps 2020](https://science.nasa.gov/svs/deep-star-maps-2020/)，可视化由 Ernie Wright（USRA）制作，含 Gaia team/ESA 等星表数据。`milkyway_2020_8k.exr` 为赤道坐标原图，`src/` 下两张 JPG 和网页中的银河图层是处理版本。本项目用其演示星空模拟，请保留来源并遵守 [NASA 媒体使用指引](https://www.nasa.gov/nasa-brand-center/images-and-media/)，不得暗示 NASA 认可或赞助。
- `data/bsc5.json` 是 Bretton Wade 整理的 [Yale Bright Star Catalog 简表](https://brettonw.github.io/YaleBrightStarCatalog/bsc5-short.json)，`src/stars.json` 是用于渲染的数值表。分发时请附上[该项目的 MIT 许可](BSC-LICENSE.txt)。
- 网页包含 [Three.js](https://github.com/mrdoob/three.js) 0.187.0，保留[其 MIT 许可](THREE-LICENSE.txt)。两份第三方许可和银河来源均内嵌于单文件网页。
