# 星海漫游 Asteria

**一次 90 秒的 WebGL 星际远航体验，与一份公开的 V19 验收记录。** 记录里的数据与结论保持原样，记录之外的数据、文档与站点允许大家一起编辑。

## 页面预览

下面三张都是当前版本在本机离线渲染后截的图（1280 px 宽），不是示意图。点链接可以看线上页面。

[![首页：主标题、四个关键数字与报告页实拍](assets/img/page-home.webp)](https://jbgz001.github.io/asteria/)

**首页** — 六章速览、关键数字与两个入口，往下是阅读路径、共创规则与仓库结构。[看线上首页 →](https://jbgz001.github.io/asteria/)

[![共创台：左侧章节与文档目录，中间编辑区，右侧实时校验](assets/img/page-workbench.webp)](https://jbgz001.github.io/asteria/workbench.html)

**共创台** — 选一章或一个文档小节，写补充说明、登记勘误或改正文，实时校验后导出补丁与 PR 描述。[看线上共创台 →](https://jbgz001.github.io/asteria/workbench.html)

[![验收记录：页首说明带、「光的远岸」标题与指标](assets/img/page-report.webp)](https://jbgz001.github.io/asteria/report/v19.html)

**验收记录** — 单文件原文，六章实测数据与结论；指向发行文件的链接保留原地址并标注为外部发行文件。[看线上验收记录 →](https://jbgz001.github.io/asteria/report/v19.html)

## 这是什么

星海漫游 Asteria 的 V19「光的远岸」验收记录是一份中文单文件 HTML，共六章：实时远航、动态分辨率、巡航转场修正、交互与画质复核、影片与原片、复测条件与边界。每章都写清了测试条件、指标表与结论，引用时以原文为准。

围绕这份记录，仓库提供四样东西：

- **记录原文** `report/v19.html`：单文件、无外部依赖，双击即可离线阅读；指向发行文件的链接保留原地址，并标注为「外部发行文件」。
- **结构化数据** `data/v19.json`：章节、指标表、时间轴与测试条件，数值逐项对应原文，可被脚本校验。
- **社区层** `data/community.json`：章节补充说明、勘误提案与术语，与记录层分开存放。
- **离线共创台** `workbench.html`：在浏览器里选一章、写说明或登记勘误、改文档小节，实时校验后导出补丁与 PR 描述。

## V19 关键数据

| 指标 | 记录值 |
| --- | --- |
| 三轮完整远航的校正用时 | 90.03–90.05 秒（90.0469 / 90.0448 / 90.0290） |
| 帧间隔中位数 | 16.7 毫秒，三轮一致；P95 17.6–18.0 毫秒 |
| 本次最大原片尺寸 | 11,520 × 6,480（环影展开 · 64 s） |
| 影片 | 5,400 帧 · 3840 × 2160 · 90 秒 · H.264 |
| 测试环境 | Windows · Chrome 159.0.8154.110 · AMD Radeon 760M · Direct3D 11 · WebGL 2 |

以上数值来自 [V19 验收记录](report/v19.html)，取样方式、剔除规则与复测边界见[第六章](report/v19.html#limits)。

## 怎么参与共创

改动落在哪一层，决定了它需要多少复核。**记录层永远只读**，勘误只登记提案，由维护者在记录修订中处理。

| 想做的事 | 写在哪里 | 怎么提交 |
| --- | --- | --- |
| 补一句口径、背景或术语 | `data/community.json` | 用共创台导出补丁，或直接改 JSON |
| 更正一个数值 | `data/community.json` 的 `errata` | 登记原值、建议值、依据与原文位置，不改记录层 |
| 改文档表述、补示例 | `README.md`、`docs/` | 直接提 PR，一人评审 |
| 改站点、样式或脚本 | `index.html`、`workbench.html`、`assets/`、`scripts/` | 直接提 PR，需跑通三套校验 |

共创台的使用路径：选章节或文档小节 → 编辑 → 右侧实时校验（错误阻塞导出）→ 下载 `.patch` 与 PR 描述 → 本地应用后提交。

```bash
git switch -c data/your-topic
git apply asteria-cocreation-YYYYMMDD.patch
node scripts/validate.mjs
git add -A && git commit -m "data(community): 补充 XX 章的口径说明"
```

分工与评审规则写在[共创宣言](docs/00-manifesto.md)，提交细节见[贡献指南](CONTRIBUTING.md)。

## 本地怎么看

不需要安装任何依赖，也不需要联网：

```bash
# 方式一：直接双击 index.html 或 report/v19.html

# 方式二：起一个本地静态服务
python3 -m http.server 8080      # 然后打开 http://localhost:8080/
node scripts/serve.mjs           # 零依赖静态服务，默认 8080 端口

# 校验：内容与原文一致、链接与资源可达、社区层与文档规则
node scripts/validate.mjs

# 改过 data/、docs/、README 后，重新生成共创台的离线数据包
node scripts/build-bundle.mjs
```

校验脚本只用 Node.js 标准库；共创台里的实时校验与 `scripts/` 跑的是同一份 `assets/js/rules.js`。

## 目录结构

```
asteria/
├── index.html            内容首页：关键数字、六章入口、阅读路径
├── workbench.html        共创台：编辑、实时校验、导出补丁
├── report/v19.html       V19 验收记录原文（单文件、离线可读）
├── data/
│   ├── v19.json          记录层：章节、指标表、测试条件
│   ├── community.json    社区层：补充说明、勘误提案、术语
│   ├── *.schema.json     两份结构说明
│   └── bundle.js         离线数据包（由脚本生成，勿手改）
├── docs/                 宣言、结构、摘要、数据字典、路线图、发布
├── scripts/              零依赖校验、数据包生成、本地服务
├── assets/               本地样式、脚本、字体、图标、截图
└── .github/              Issue / PR 模板、Pages 部署工作流
```

## 许可

- 代码（HTML、CSS、JavaScript、脚本）：[MIT](LICENSE)
- 记录、文档与数据：CC BY 4.0，见 [LICENSE-CONTENT](LICENSE-CONTENT)
- 字体：Liberation Serif / Mono 的拉丁子集，SIL OFL 1.1，见 [assets/fonts/OFL.txt](assets/fonts/OFL.txt)
- 原始画面素材署名：Solar System Scope、NASA，详见内容许可文件

## 社交预览图

仓库卡片的预览图是 `assets/img/social-preview.png`（1280 × 640，由报告页真实截图排版而成）。GitHub 不提供设置它的 API，需要手动上传一次：**Settings → Social preview → Upload an image**，选择该文件。换图后同样走这一步。

## 在线站点

<https://jbgz001.github.io/asteria/> — 首页、验收记录原文与共创台都由 GitHub Pages 托管。站点只是方便在线阅读；上文的记录原文与数据在本仓库内即可完整查看。
