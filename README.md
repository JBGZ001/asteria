# 星海漫游 Asteria

一次 90 秒的 WebGL 星际远航体验，与一份公开的验收记录。

![V19 验收记录页面截图：深空底色、章节标题「光的远岸」、五张星球原片与关键指标](assets/img/report-preview.webp)

[在线读完整记录](https://jbgz001.github.io/asteria/report/v19.html) · [打开共创台](https://jbgz001.github.io/asteria/workbench.html) · [共创宣言](docs/00-manifesto.md) · [贡献指南](CONTRIBUTING.md)

这个仓库把 V19「光的远岸」验收记录完整收纳进来，并补上结构化数据、离线站点、协作规则与零依赖校验脚本。**记录保持原样，其余部分允许大家一起编辑、创造。**

## 这是什么

星海漫游 Asteria 的 V19 验收记录是一份中文单文件 HTML，共六章：实时远航、动态分辨率、巡航转场修正、交互与画质复核、影片与原片、复测条件与边界。

本仓库做四件事：

1. **保存记录**：`report/v19.html` 可独立阅读，数据与结论不改动；指向发行文件的链接保留原地址并标注为“外部发行文件”。
2. **让数据可用**：`data/v19.json` 把章节、指标表、时间轴与测试条件转成结构化字段，数值逐项对应原文，可被脚本校验。
3. **让编辑可操作**：`workbench.html` 是离线共创台，在浏览器里选一章、写补充说明或登记勘误、改文档小节，实时校验后直接下载补丁与 PR 描述。
4. **让协作可持续**：`docs/` 写明谁能改什么、如何提案、如何评审、如何署名。

## V19 一览

| 指标 | 记录值 |
| --- | --- |
| 三轮完整远航的校正用时 | 90.03–90.05 秒 |
| 帧间隔中位数 | 16.7 ms（三轮一致） |
| 本次最大原片尺寸 | 11,520 × 6,480 |
| 影片 | 5,400 帧 · 3840 × 2160 · 90 秒 · H.264 |
| 测试环境 | Windows · Chrome 159.0.8154.110 · AMD Radeon 760M · Direct3D 11 · WebGL 2 |

以上数值来自 [V19 验收记录](report/v19.html)，完整条件见[第六章](report/v19.html#limits)。

## 共创台：在浏览器里改一章

![共创台截图](assets/img/preview-workbench.webp)

打开 [`workbench.html`](workbench.html)（双击文件即可，断网也能用）：

- **记录层只读**：章节数值、时间轴、原片清单都从 `data/v19.json` 读取，页面上不可修改；
- **社区层可写**：`data/community.json` 里保存章节补充说明、勘误提案与术语，每条都有 `id`、类型与署名；
- **文档可改**：`README.md`、`CONTRIBUTING.md` 与 `docs/*.md` 按 `##` 小节编辑，标题层级与其它小节不受影响；
- **实时校验**：浏览器与 `scripts/` 共用 `assets/js/rules.js`；错误阻塞导出，提示不阻塞；
- **导出**：生成 unified diff 补丁、PR 描述，可直接 `git apply`。

补丁只触碰 `data/community.json` 与被改过的文档小节，不会改动验收记录正文，也不会改动 `data/v19.json` 的既有数值。勘误一律先登记为 `proposed`，由记录维护者在记录修订中处理。

仓库地址集中在 [`assets/js/config.js`](assets/js/config.js)，本仓库为 `JBGZ001/asteria`；fork 或迁移时只改 `repo.owner` 与 `repo.name`，首页、共创台与 PR 描述里的链接会一起生效。

## 社交预览图

仓库卡片用的预览图是 `assets/img/social-preview.png`（1280 × 640，由报告页真实截图排版而成）。

GitHub 没有提供设置它的 API，需要手动上传一次：**Settings → Social preview → Upload an image**，选择该文件即可。换图后同样走这一步。

## 快速开始

```bash
# 直接打开：双击 index.html，或
python3 -m http.server 8080      # http://localhost:8080/
node scripts/serve.mjs           # 零依赖本地服务，默认 8080 端口

# 校验数据、链接与共创链路（仅需 Node.js，无需安装依赖）
node scripts/validate.mjs

# 改过 data/、docs/ 或 README 后，重新生成共创台的离线数据包
node scripts/build-bundle.mjs
```

站点不加载任何 CDN、网络字体或第三方脚本；断网后仍可完整浏览。

## 阅读顺序

1. [项目首页](index.html)：项目是什么、怎么读记录、怎么参与。
2. [V19 验收摘要](docs/02-v19-summary.md)：只依据原文的六章要点与结论边界。
3. [验收记录原文](report/v19.html)：完整数据、方法与限制条件。
4. [数据字典](docs/03-data-dictionary.md)：字段、单位与校验规则。
5. [共创宣言](docs/00-manifesto.md)：分层权限、提案、评审与署名。

## 仓库结构

```text
asteria/
├── index.html            项目首页（纯静态、离线可开）
├── workbench.html        共创台（浏览器内编辑、校验、生成补丁）
├── report/v19.html       V19 验收记录，单文件自包含
├── data/                 记录层、社区层、Schema 与离线数据包
├── docs/                 宣言、结构、摘要、字典、路线图、发布
├── scripts/              零依赖校验、数据包生成与本地服务
├── assets/               本地样式、字体、图标、截图
└── .github/              Issue / PR 模板与 Pages 工作流
```

详细说明见[项目结构与技术说明](docs/01-structure.md)。

## 参与共创

- 想补说明、改文档：用[共创台](workbench.html)改完导出补丁，或直接开 PR。
- 想改数值：不要直接改 `data/v19.json`；在共创台登记勘误提案，附原值与原文位置。
- 想改站点或脚本：直接开 PR，一名维护者评审。
- 想改验收记录：只接受标注、排版与可访问性修订；涉及数值或结论需要两名记录维护者复核。
- 想提需求：用 Issue 模板说明属于哪一层、影响哪些章节。

开始之前请读[贡献指南](CONTRIBUTING.md)与[行为准则](CODE_OF_CONDUCT.md)。安全问题请按[SECURITY.md](SECURITY.md)私下报告。

## 外部发行文件

实时远航页面、对照画廊、影片与 8 张原片属于发行包，**不在本仓库中**。报告里的链接保持原地址，并标注为“外部发行文件”。请不要把这些文件当作已有内容，也不要把它们提交进 Git；本地验收时可将发行包放入 `report/`。

## 许可与署名

- 代码（HTML、CSS、JavaScript、脚本）：[MIT](LICENSE)
- 记录、数据与文档：[CC BY 4.0](LICENSE-CONTENT)

内容许可保留上游署名：行星底图改编自 [Solar System Scope](https://www.solarsystemscope.com/textures/)（CC BY 4.0）；月面资料来自 NASA / GSFC / Arizona State University、LROC 与 LOLA；星历来自 NASA / JPL DE440s。

---

## English

Asteria is a 90-second WebGL interstellar voyage. This repository publishes its V19 acceptance record as-is, alongside structured data, an offline static site, a collaboration model, and dependency-free validation scripts. The live voyage page, gallery, film, and full-resolution stills are external release files and are not included here.

Code is licensed under MIT; the record, data, and documentation are licensed under CC BY 4.0 with upstream credits preserved.

Start with `index.html`, then read [`docs/02-v19-summary.md`](docs/02-v19-summary.md). Open [`workbench.html`](workbench.html) to add chapter notes, file errata as proposals, or edit a documentation section in the browser, then export a patch and PR description. Contribute via pull requests; see [`CONTRIBUTING.md`](CONTRIBUTING.md).
