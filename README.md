# 星海漫游 Asteria

一次 90 秒的 WebGL 星际远航体验，与一份公开的验收记录。

这个仓库把 V19「光的远岸」验收记录完整收纳进来，并补上结构化数据、离线站点、协作规则与零依赖校验脚本。**记录保持原样，其余部分允许大家一起编辑、创造。**

![项目首页截图](assets/img/preview-home.png)

## 这是什么

星海漫游 Asteria 的 V19 验收记录是一份中文单文件 HTML，共六章：实时远航、动态分辨率、巡航转场修正、交互与画质复核、影片与原片、复测条件与边界。

本仓库做三件事：

1. **保存记录**：`report/v19.html` 可独立阅读，数据与结论不改动；指向发行文件的链接保留原地址并标注为“外部发行文件”。
2. **让数据可用**：`data/v19.json` 把章节、指标表、时间轴与测试条件转成结构化字段，数值逐项对应原文，可被脚本校验。
3. **让协作可持续**：`docs/` 写明谁能改什么、如何提案、如何评审、如何署名。

## V19 一览

| 指标 | 记录值 |
| --- | --- |
| 三轮完整远航的校正用时 | 90.03–90.05 秒 |
| 帧间隔中位数 | 16.7 ms（三轮一致） |
| 本次最大原片尺寸 | 11,520 × 6,480 |
| 影片 | 5,400 帧 · 3840 × 2160 · 90 秒 · H.264 |
| 测试环境 | Windows · Chrome 159.0.8154.110 · AMD Radeon 760M · Direct3D 11 · WebGL 2 |

以上数值来自 [V19 验收记录](report/v19.html)，完整条件见[第六章](report/v19.html#limits)。

## 快速开始

```bash
# 直接打开：双击 index.html，或
python3 -m http.server 8080      # http://localhost:8080/
node scripts/serve.mjs           # 零依赖本地服务，默认 8080 端口

# 校验数据与链接（仅需 Node.js，无需安装依赖）
node scripts/validate.mjs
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
├── report/v19.html       V19 验收记录，单文件自包含
├── data/                 结构化数据与 JSON Schema
├── docs/                 宣言、结构、摘要、字典、路线图、发布
├── scripts/              零依赖校验与本地服务
├── assets/               本地样式、字体、图标、截图
└── .github/              Issue / PR 模板与 Pages 工作流
```

详细说明见[项目结构与技术说明](docs/01-structure.md)。

## 参与共创

- 想改站点、文档或脚本：直接开 PR，一名维护者评审。
- 想改数据：只做与原文一致的转录，附上原文位置与校验结果。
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

Start with `index.html`, then read [`docs/02-v19-summary.md`](docs/02-v19-summary.md). Contribute via pull requests; see [`CONTRIBUTING.md`](CONTRIBUTING.md).
