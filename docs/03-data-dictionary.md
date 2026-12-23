# 数据字典与内容规范

`data/v19.json` 是 [report/v19.html](../report/v19.html) 的结构化转录，面向社区编辑、引用与自动校验。它不产生新数据，也不替原文下结论。

## 文件

| 文件 | 层 | 作用 |
| --- | --- | --- |
| `data/v19.json` | 记录层 | V19 的章节、指标表、时间轴、测试项、影片信息、限制条件与发行文件清单 |
| `data/v19.schema.json` | 记录层 | JSON Schema（2020-12），描述字段形状与枚举值 |
| `data/community.json` | 社区层 | 章节补充说明、勘误提案与术语；用共创台编辑 |
| `data/community.schema.json` | 社区层 | 社区层结构说明 |
| `data/bundle.js` | 生成物 | 离线数据包，供 `workbench.html` 在 `file://` 下读取 |

`*.schema.json` 只描述“长什么样”，不验证“数值对不对”。记录层数值与原文的一致性由 `scripts/check-content.mjs` 检查；社区层与文档规则由 `assets/js/rules.js` 检查（`scripts/check-cocreation.mjs` 用同一份实现复核）。

## 社区层 `community.json`

| 字段 | 类型 | 规则 |
| --- | --- | --- |
| `schemaVersion` | string | 必须为 `1.0.0` |
| `policy` | string | 一句话说明记录层为何不可改、勘误如何处理 |
| `chapters` | object | 键名必须是记录层已有的章节 id（`performance`、`resolution`、`passages`、`tests`、`movie`、`limits`） |
| `chapters.*.notes[]` | array | 每条含 `id`、`kind`、`text`、`author`；`kind` 取 `note`、`context`、`question` |
| `chapters.*.errata[]` | array | 每条含 `id`、`path`、`from`、`to`、`reason`、`evidence`、`status` |
| `glossary[]` | array | 每条含 `term`、`definition`、`author` |

字段细节：

- `id`：3–40 位小写字母、数字或连字符，章节内唯一，便于在 Issue 与 PR 中引用。
- `text`：8–600 字，纯文本，不允许 HTML；出现原文之外的数值会给出提示。
- `author`：2–32 位字母、数字、汉字、点或连字符，可带 `@` 前缀。
- `errata.path`：指向记录层的路径，例如 `chapters[0].metrics[0].rows[0].p95Ms`。
- `errata.from`：必须与记录层当前值完全一致，防止记错原值；`to` 必须与原值不同，且类型一致。
- `errata.status`：固定 `proposed`。勘误是提案，不直接改记录层。
- `errata.evidence`：原文位置（`report/v19.html#performance`）或仓库内证据路径。

共创台会按这些规则实时校验，并在导出前检查是否还有阻塞项。改了社区层或文档后，记得运行 `node scripts/build-bundle.mjs` 重新生成离线数据包。

## 顶层字段

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `$schema` | string | 指向同目录的 `v19.schema.json` |
| `schemaVersion` | string | 数据结构版本，语义化版本号；字段含义变化时递增 |
| `project` | object | 项目名、代号、发行号、语言 |
| `report` | object | 报告标题、路径、格式、是否可独立阅读、数据政策 |
| `environment` | object | 测试平台、浏览器、显卡、图形接口、窗口、画质、网络、动态效果 |
| `headline` | array | 首页展示的四项关键指标 |
| `chapters` | array | 六章内容，顺序与原文一致 |
| `externalFiles` | array | 报告引用但不在仓库中的发行文件 |
| `attribution` | array | 上游素材署名 |

### `project`

| 字段 | 示例 |
| --- | --- |
| `name` | `星海漫游 Asteria` |
| `slug` | `asteria` |
| `tagline` | `一次 90 秒的 WebGL 星际远航` |
| `release` | `V19` |
| `codename` | `光的远岸` |
| `language` | `zh-CN` |

### `report`

| 字段 | 说明 |
| --- | --- |
| `id` | `v19` |
| `title` | 原始 `<title>` |
| `heading` | 原始 `<h1>` |
| `path` | 原文相对路径，必须是仓库内文件 |
| `format` | 目前只有 `single-file-html` |
| `independent` | 是否可脱离发行包独立阅读，V19 为 `true` |
| `summary` | 一句话说明，不得加入原文没有的结论 |
| `dataPolicy` | 转录原则 |

### `environment`

全部为字符串，保持原文写法（例如 `1920 × 1080`、`WebGL 2`）。`quality` 记录为“自动画质”，`network` 记录为“断网”，`display` 记录为“系统允许动态效果”。

### `headline`

每项包含 `id`、`label`、`display`、`unit` 与 `values`。

| 项 | 含义 |
| --- | --- |
| `voyage-duration` | 三轮远航校正用时，`values` 为三轮秒数 |
| `frame-interval` | 三轮帧间隔中位数 |
| `max-still-size` | 最大原片尺寸，`values` 为宽、高 |
| `film-frames` | 影片总帧数 |

`display` 是给人看的写法（`90.03–90.05 s`），`values` 是给程序用的原始数值。两者必须同时与原文一致。

## `chapters`

六章按原文顺序排列，`id` 与报告中的 section 锚点一致：

| `id` | 编号 | 标题 | 锚点 |
| --- | --- | --- | --- |
| `performance` | 01 | 实时远航 | `#performance` |
| `resolution` | 02 | 动态分辨率 | `#resolution` |
| `passages` | 03 | 巡航转场修正 | `#passages` |
| `tests` | 04 | 交互与画质复核 | `#tests` |
| `movie` | 05 | 影片与原片 | `#movie` |
| `limits` | 06 | 复测条件与边界 | `#limits` |

每章必有：

| 字段 | 说明 |
| --- | --- |
| `id` | 必须等于报告 section 的 `id` |
| `number` | 两位字符串，如 `01` |
| `title` | 章节标题，不含编号 |
| `anchor` | `#` 加 `id` |
| `intro` | 章节导语，必须与原文逐字一致 |

按章可选的字段：

| 字段 | 出现章节 | 说明 |
| --- | --- | --- |
| `metrics` | 01、02 | 指标表 |
| `methodology` | 01 | 计时方法与指标含义 |
| `resolutions` / `timeline` / `retest` / `manualPresets` / `notes` | 02 | 分辨率档位、时间轴、复测与手动档位 |
| `beforeAfter` / `jupiterMaxGapMs` / `tenStarSeconds` / `checkedBehaviors` / `passedChecks` | 03 | 修正前后对比与巡航检查 |
| `evidencePath` / `evidenceFormat` / `items` | 04 | 证据目录与十组复核项 |
| `film` / `photos` | 05 | 影片参数与八张原片 |
| `items` | 06 | 四条边界条件 |

### `metrics`

```json
{
  "id": "voyage-runs",
  "title": "三轮完整远航",
  "source": "report/v19.html#performance",
  "columns": [
    { "key": "round", "label": "轮次", "type": "integer" },
    { "key": "durationSeconds", "label": "全片 / 秒", "type": "number", "unit": "s" }
  ],
  "rows": [
    { "round": 1, "durationSeconds": 90.0469 }
  ]
}
```

- `columns[].label` 必须与报告表头完全一致，包括全角空格、斜杠与单位。
- `columns[].key` 使用小驼峰，数值字段以单位结尾（`Seconds`、`Ms`），布尔与计数除外。
- `rows` 的长度必须等于原文表格行数；每一行必须包含全部列。
- 不新增派生列。原文没有的百分比、平均值、增长率都不写入。

### `timeline`

```json
{
  "unit": "s",
  "totalSeconds": 90,
  "rounds": [
    {
      "round": 1,
      "segments": [{ "start": 0, "end": 3.42, "resolution": "fhd" }]
    }
  ]
}
```

- `segments` 必须首尾相接：`segments[0].start` 为 0，后一段的 `start` 等于前一段的 `end`，最后一段的 `end` 等于 `totalSeconds`。
- `resolution` 引用 `resolutions[].id`。
- 时间轴来自报告中的色带按钮标题，不是重新采样。

### `film`

| 字段 | 说明 |
| --- | --- |
| `container` | `MP4` |
| `frames` | 5,400 |
| `width` / `height` | 3840 / 2160 |
| `durationSeconds` | 90 |
| `codec` | `H.264` |
| `keyframes` | 90 |
| `audio` | `48 kHz · 双声道 · AAC-LC` |
| `decodedVideoFrames` / `decodedAudioPackets` | 5,400 / 4,219 |
| `seekPoints` | 25 |
| `droppedFramesParallel` / `droppedFramesSolo` | 67 / 0 |
| `duplicateFrameCheckSize` | `160 × 90` |
| `duplicateFramesFound` | 0 |

### `photos`

每项包含 `id`、`caption`、`timeSeconds`、`width`、`height`、`file`。`file` 必须能在 `externalFiles` 中找到同名条目，且 `width` / `height` 与报告中的原片尺寸一致。

## `externalFiles`

| 字段 | 说明 |
| --- | --- |
| `path` | 报告中的原始相对地址 |
| `kind` | `page`、`video` 或 `image` |
| `label` | 人类可读名称 |
| `includedInRepository` | 固定为 `false`，用于提醒“不在仓库中” |
| `note` | 说明与放置方式 |

报告里出现的每一个 `Asteria-V19-*` 链接都必须登记在这里；反过来，登记的每一项也必须在报告中被引用。

## 数值与单位规范

1. **不改精度。** 原文 `34.0` 不写成 `34`，`3.400` 不写成 `3.4`，`90.00` 不写成 `90`。JSON 解析后数值相等，但源码文本应保持可读的原精度。
2. **不换算单位。** 原文用秒就写 `unit: "s"`，用毫秒就写 `"ms"`；`48 kHz` 保留为字符串，不换算成 48000。
3. **不重算。** 不把三轮时长求平均，不把 P95 改成 P99，不把停留时长换算成百分比。
4. **区间用连接号。** 原文的 `90.03–90.05` 使用 en dash，不改成波浪号或 `~`。
5. **乘号与度号。** 尺寸用 `×`，角度用 `°`；单位与数字之间保留半角空格，与原文一致。
6. **计数用千分位。** 原文写 `5,400`，数据里用数字 `5400`，`display` 字段保留原写法。

## 校验规则

`node scripts/validate.mjs` 会执行：

**内容侧（`check-content.mjs`）**

- 六章编号连续，`id` 在报告中存在对应 section；
- 每章导语、十组测试说明、四条限制条件、方法说明与补充结论都能在原文中逐字找到；
- 指标表数量、表头文字、列数与行数都与原文一致；
- 每行包含全部列字段；
- 分辨率时间轴首尾相接，总时长等于 90 秒；
- 每轮三种分辨率的停留时长合计约等于整轮时长（容差 0.02 秒）；
- 解码帧数等于总帧数，关键帧少于总帧数，单独复播掉帧为 0；
- 原片数量为 8，且都登记在 `externalFiles`；
- JSON 中的每一个数字都能在原文中找到一个等值数字；
- 报告中的发行文件链接与 `externalFiles` 双向对应，且对应文件确实不在仓库里。

**链接侧（`check-links.mjs`）**

- 站内链接目标存在，锚点在目标页面中存在；
- 样式表、脚本、字体、图标、截图路径存在；
- 页面与 CSS 中不存在指向网络的资源；
- 外部署名链接仅允许 Solar System Scope、Creative Commons 与 Contributor Covenant 三个域名；
- Markdown 相对链接存在（标题锚点不一致时给出提示）。

## 新增一个发行版本

1. 把新记录放入 `report/`，文件名与发行号对应，例如 `report/v20.html`。
2. 复制 `data/v19.json` 为 `data/v20.json`，递增 `schemaVersion`，逐项替换数值与条件。
3. 更新 `data/v19.schema.json` 中与版本相关的描述，或新增 `v20.schema.json`。
4. 在 `scripts/check-content.mjs` 中登记新版本与报告的对应关系；当前脚本以 V19 为基准，新增版本需要显式接入。
5. 更新首页的指标卡、章节索引与 `README.md`。
6. 运行 `node scripts/validate.mjs`，附在 PR 中。

不要在一个文件里混放两个版本的数据；版本之间保持独立，便于对照。

## 文案与内容规范

- **章节标题**：`01　实时远航`，编号与标题之间使用全角空格。
- **指标名称**：沿用原文的“帧间隔中位数”“换章峰值”“全程峰值”“校正用时”，不要自创“平均帧率”“流畅度评分”。
- **结论措辞**：只描述记录中出现的范围与条件。避免“证明”“保证”“完全流畅”等超出记录的判断。
- **缺失与未知**：写成“未覆盖”“原因未被独立确认”，不要用推测补齐。
- **外部文件**：首次出现时写明“外部发行文件，不在本仓库中”。
- **译名**：项目名统一为“星海漫游 Asteria”，发行代号统一为“光的远岸”。
- **英文**：仅在 README 摘要、代码标识与必要的技术名词中使用；正文以中文为主。

## 引用与证据

- 引用数值时给出章节锚点，例如 `report/v19.html#performance`。
- 引用测试项时同时给出 `tests/v19` 中的证据文件后缀名（如 `seams`、`controls`），但不要伪造文件内容。
- 引用原片时给出片内时间与像素尺寸，例如“环影展开，64 s，11520 × 6480”。
- 上游素材的署名不可省略，详见 [LICENSE-CONTENT](../LICENSE-CONTENT)。
