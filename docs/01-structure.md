# 项目结构与技术说明

## 目录

```text
asteria/
├── index.html                 项目首页（纯静态、离线可开）
├── workbench.html             共创台：编辑社区层与文档小节
├── report/
│   └── v19.html               V19「光的远岸」验收记录，单文件自包含
├── data/
│   ├── v19.json               记录层：章节、指标表、测试条件、发行文件清单
│   ├── v19.schema.json        记录层结构说明（JSON Schema）
│   ├── community.json         社区层：补充说明、勘误提案、术语
│   ├── community.schema.json  社区层结构说明
│   └── bundle.js              自动生成的离线数据包（共创台用，勿手改）
├── docs/
│   ├── README.md              文档索引
│   ├── 00-manifesto.md        共创宣言与协作模型
│   ├── 01-structure.md        本文件
│   ├── 02-v19-summary.md      V19 验收摘要
│   ├── 03-data-dictionary.md  数据字典与内容规范
│   ├── 04-roadmap.md          路线图
│   └── 05-publishing.md       GitHub Pages 发布与托管
├── assets/
│   ├── css/base.css           设计变量、星空背景、导航、页脚、动效
│   ├── css/home.css           首页布局
│   ├── css/workbench.css      共创台布局与表单
│   ├── js/site.js             渐显动效（无依赖、可降级）
│   ├── js/config.js           仓库地址与模板链接（集中配置）
│   ├── js/rules.js            共创规则：浏览器与 Node 共用
│   ├── js/diff.js             unified diff 生成、预览与回放
│   ├── js/workbench.js        共创台交互
│   ├── img/favicon.svg        内联绘制的站点图标
│   ├── img/report-preview.webp    报告页截图（首页首屏主视觉）
│   ├── img/preview-workbench.webp 共创台截图（首页懒加载）
│   ├── img/galaxy.webp            银河系板块截图（README 用）
│   ├── img/social-preview.png     社交预览图 1280×640（手动上传到仓库设置）
│   └── fonts/                 本地 WOFF2 子集与 OFL 许可
├── scripts/
│   ├── validate.mjs           总校验入口
│   ├── check-content.mjs      数据与原文比对
│   ├── check-links.mjs        链接、锚点、资源与联网依赖检查
│   ├── check-cocreation.mjs   社区层、文档规则、补丁回放与入口检查
│   ├── build-bundle.mjs       生成 data/bundle.js（--check 只比对）
│   ├── serve.mjs              零依赖本地静态服务
│   └── lib/util.mjs           共用工具
├── .github/
│   ├── ISSUE_TEMPLATE/        Issue 模板与模板选择页
│   ├── pull_request_template.md
│   └── workflows/pages.yml    GitHub Pages 部署
├── README.md
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
├── LICENSE                    代码：MIT
├── LICENSE-CONTENT            内容：CC BY 4.0
├── .nojekyll                  让 Pages 原样发布 `assets/` 等目录
└── .gitignore
```

## 技术选择

站点只使用 HTML、CSS 与少量原生 JavaScript：

- **无构建步骤**：克隆后直接打开 `index.html` 即可，不需要安装依赖。
- **无第三方包**：`scripts/` 只用 Node.js 标准库；`package.json` 里没有 `dependencies`。
- **无网络请求**：不加载 CDN、网络字体、第三方脚本、统计或追踪代码。页面内的外链只有署名用途，不参与渲染。
- **渐进增强**：渐显动效由 `IntersectionObserver` 驱动；脚本不可用或用户开启“减少动态效果”时，内容直接可见。
- **共享视觉语言**：首页沿用验收记录的深空底色、细线分隔、宋体式标题与等宽数字，颜色变量集中在 `assets/css/base.css` 的 `:root` 中；`prefers-reduced-motion` 下关闭全部动效与平滑滚动。

## 共创台怎么在离线状态下工作

`file://` 页面无法 `fetch` 本地 JSON，因此共创台不读文件，而是读一个预先生成的经典脚本：

- `scripts/build-bundle.mjs` 把 `data/v19.json`、`data/community.json`、`README.md`、`CONTRIBUTING.md` 与 `docs/*.md` 打包成 `data/bundle.js`（`window.ASTERIA_BUNDLE`，约 74 KB）；
- 页面载入后，编辑只发生在内存与 `localStorage` 草稿里，不写回源文件；
- 校验规则放在 `assets/js/rules.js`，用 UMD 包装：浏览器 `<script>` 直接运行，Node 用 `node:vm` 加载同一个文件；
- 补丁由 `assets/js/diff.js` 生成 unified diff，并提供 `apply()` 用于自检回放；
- 改过 `data/` 或 `docs/` 后必须重跑 `node scripts/build-bundle.mjs`，`scripts/check-cocreation.mjs` 会比对数据包是否过期。

## 字体与图标如何本地化

| 资产 | 来源 | 用途 |
| --- | --- | --- |
| `assets/fonts/asteria-serif.woff2` | Liberation Serif 的拉丁子集，SIL OFL 1.1 | 首页标题、章节名的拉丁字形 |
| `assets/fonts/asteria-mono.woff2` | Liberation Mono 的拉丁子集，SIL OFL 1.1 | 指标数值、编号、代码与航线标注 |
| `assets/fonts/OFL.txt` | 随字体分发 | 字体许可全文 |
| `assets/img/favicon.svg` | 仓库内手绘 | 站点图标 |

说明：

- 两个字体用 `pyftsubset` 只保留拉丁字母、数字、标点、箭头与制表符，转成 WOFF2 后各约 12 KB（原始 TTF 合计约 700 KB）。首屏字体体积因此从 700 KB 级降到 24 KB 级，且仍不发起任何网络请求。
- 字体通过 `@font-face` 以 `font-display: swap` 加载；`file://` 下同样可用（不使用 `preload`，避免跨源预取被浏览器拦截）。
- 中文字形不使用网络字体。`--serif` 会依次回退到 Songti SC、Noto Serif CJK SC、Source Han Serif SC、SimSun；`--sans` 回退到系统 UI 字体与 PingFang SC / 微软雅黑 / Noto Sans CJK。这样做是为了避免把 20 MB 级别的 CJK 字体塞进仓库，同时保持离线可读。
- 图标全部是内联 SVG 或 CSS 绘制，没有图标字体。
- 验收记录页保持单文件：样式内联、首图以内嵌 base64 形式存在，因此即使单独拷走 `report/v19.html` 也能完整显示。

替换字体时，把新字体放入 `assets/fonts/`，更新 `base.css` 顶部的 `@font-face` 与变量即可；同时确认新字体的许可允许 redistribution，并在 `assets/fonts/` 中保留许可文本。

## 验收记录为什么是单文件

`report/v19.html` 直接来自发行包，原始文件约 660 KB，其中约 638 KB 是一张应用内摄影底图的 base64 数据。仓库在导入时只做了四类附加，正文与数据未改：

1. 在 `<body>` 之后加入一条 `repo-band` 说明带：返回项目首页、提示外部发行文件；
2. 给指向发行文件的链接追加 `class="ext"`、`title` 与“外部发行文件”角标；
3. 在 `<head>` 中补充页面描述与内联 SVG 图标；
4. 在原有 `<style>` 末尾追加带 `repo-` / `.ext` 前缀的少量规则，并为打印与窄屏补充角标样式。

所有新增样式都使用独立前缀，不覆盖原记录的布局规则。校验脚本会确认六章导语、十组测试说明、四条边界条件与全部指标数值仍与原文逐字一致。

## 发行文件与仓库边界

以下文件属于外部发行包，**不在本仓库中**。报告里的链接保留原始相对地址，并标注为“外部发行文件”；点击时若文件不存在，会得到本地服务的 404 提示，而不是被伪装成已有内容。

| 文件 | 类型 | 说明 |
| --- | --- | --- |
| `Asteria-V19-offline.html` | 页面 | 实时远航页面（`#solar/film`、`#solar/cruise`、`#solar/grand`、`#galaxy`） |
| `Asteria-V19-gallery.html` | 页面 | 对照画廊（含 `#83` 遮日对照） |
| `Asteria-V19-voyage.mp4` | 影片 | 90 秒、3840 × 2160、5,400 帧 |
| `Asteria-V19-first-light-6K.png` | 原片 | 月岭初光，4 s，5760 × 3240 |
| `Asteria-V19-earthrise-8K.png` | 原片 | 地球离岭，22 s，7680 × 4320 |
| `Asteria-V19-transit-6K.png` | 原片 | 卫星过境，39 s，5760 × 3240 |
| `Asteria-V19-storm-8K.png` | 原片 | 回望风眼，52 s，7680 × 4320 |
| `Asteria-V19-rings-12K.png` | 原片 | 环影展开，64 s，11520 × 6480 |
| `Asteria-V19-eclipse-6K.png` | 原片 | 一瞬遮日，83 s，5760 × 3240 |
| `Asteria-V19-return-8K.png` | 原片 | 日光初返，83.75 s，7680 × 4320 |
| `Asteria-V19-far-shore-6K.png` | 原片 | 光的远岸，90 s，5760 × 3240 |

这份清单同时登记在 `data/v19.json` 的 `externalFiles` 字段中，链接校验脚本会核对“报告里出现的发行文件”和“数据里登记的发行文件”是否一一对应。

本地验收时，可以把发行文件放进 `report/`，报告里的链接即可直接打开；`scripts/serve.mjs` 的 404 页面也提示了这一点。请勿把影片与原片提交进 Git。

## 数据如何流动

```text
report/v19.html  ── 逐字转录 ──▶  data/v19.json  ── 校验 ──▶  scripts/validate.mjs
        │                              │
        └────── 首页与文档引用 ────────┘
```

- `data/v19.json` 不产生新数据，只把表格、条件与清单转成字段。
- `scripts/check-content.mjs` 反向检查：JSON 中的每一段引文都必须出现在原文里，每一个数字都必须能在原文中找到。
- `scripts/check-links.mjs` 检查站内链接、锚点、样式与字体引用，并阻止任何联网资源。

## 本地预览

任选一种：

```bash
# 1. 直接打开
#    双击 index.html；报告在 report/v19.html

# 2. Python 静态服务（无需安装任何包）
python3 -m http.server 8080
#    http://localhost:8080/

# 3. 仓库自带的零依赖服务
node scripts/serve.mjs --port 8080

# 4. 校验
node scripts/validate.mjs
```

建议用本地服务而不是 `file://` 打开：报告的章节锚点、文档链接与 404 提示在服务下更稳定。

## 浏览器与降级

- 目标浏览器：近两年的 Chrome、Edge、Firefox、Safari，桌面与移动端。
- 首页在无 JavaScript 时仍完整可读，只是没有渐显动画。
- 开启“减少动态效果”时，星光闪烁、虚线漂移与渐显都会关闭。
- 验收记录页保留原始打印样式，打印时隐藏仓库说明带与导航。

## 体积

- `report/v19.html` 约 658 KB，几乎全部来自内嵌底图；
- 字体合计约 700 KB；
- 其余 HTML、CSS、JS、JSON 与文档合计不到 150 KB。

如果更在意首屏体积，可以把底图抽成独立文件，但这会破坏“单文件可独立阅读”的属性，因此默认不做。
