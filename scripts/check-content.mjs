/**
 * 内容校验：确认 data/v19.json 与 report/v19.html 说的是同一件事。
 * 不联网、不依赖第三方包。
 */
import path from "node:path";
import {
  ROOT,
  read,
  exists,
  collapse,
  htmlToText,
  attributeText,
  getTags,
  numericSet,
  collectNumbers,
} from "./lib/util.mjs";

const errors = [];
const warnings = [];
let checks = 0;

function ok(cond, message, detail) {
  checks += 1;
  if (!cond) errors.push(detail ? `${message}：${detail}` : message);
  return cond;
}

function near(a, b, tolerance = 0.01) {
  return Math.abs(a - b) <= tolerance;
}

const data = JSON.parse(read("data/v19.json"));
const reportRel = "report/v19.html";
ok(exists(reportRel), "报告文件存在", reportRel);
const html = read(reportRel);
const text = collapse(htmlToText(html) + " " + attributeText(html));
const reportNumbers = numericSet(text);

/* ---------- 1. 章节与原文结构 ---------- */
ok(data.chapters.length === 6, "章节数量应为 6", String(data.chapters.length));

for (const [index, chapter] of data.chapters.entries()) {
  const expectedNumber = String(index + 1).padStart(2, "0");
  ok(chapter.number === expectedNumber, `第 ${expectedNumber} 章编号不连续`, chapter.number);
  ok(html.includes(`id="${chapter.id}"`), `报告缺少章节锚点 #${chapter.id}`);
  ok(
    text.includes(`${chapter.number} ${chapter.title}`) || text.includes(`${chapter.title}`),
    `报告正文找不到章节标题「${chapter.title}」`
  );
  ok(text.includes(collapse(chapter.intro)), `章节「${chapter.title}」的导语与原文不一致`);
}

/* ---------- 2. 每段原文必须逐字存在 ---------- */
const quoted = [];
for (const chapter of data.chapters) {
  for (const item of chapter.items ?? []) {
    if (item.summary) quoted.push([`${chapter.title} / ${item.title}`, item.summary]);
    if (item.text) quoted.push([`${chapter.title} / ${item.id}`, item.text]);
  }
  for (const method of chapter.methodology ?? []) {
    quoted.push([`${chapter.title} / ${method.label}`, method.text]);
  }
  for (const note of chapter.notes ?? []) quoted.push([`${chapter.title} / 注`, note]);
  for (const check of chapter.passedChecks ?? []) quoted.push([`${chapter.title} / 结论`, check]);
}
for (const [label, snippet] of quoted) {
  ok(text.includes(collapse(snippet)), `原文核对失败（${label}）`, snippet.slice(0, 32) + "…");
}

/* ---------- 3. 表格形状 ---------- */
const tables = [...html.matchAll(/<table[\s\S]*?<\/table>/gi)].map((m) => m[0]);
const metrics = data.chapters.flatMap((chapter) =>
  (chapter.metrics ?? []).map((metric) => ({ chapter, metric }))
);
ok(tables.length === metrics.length, "指标表数量与报告不一致", `${tables.length} vs ${metrics.length}`);

tables.forEach((table, i) => {
  const entry = metrics[i];
  if (!entry) return;
  const { chapter, metric } = entry;
  const headerCells = [...table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)].map((m) =>
    collapse(htmlToText(m[1]))
  );
  const body = /<tbody>([\s\S]*?)<\/tbody>/i.exec(table)?.[1] ?? "";
  const rowCount = [...body.matchAll(/<tr\b/gi)].length;
  ok(
    rowCount === metric.rows.length,
    `表格行数与原文不一致（${chapter.title} / ${metric.title}）`,
    `${rowCount} vs ${metric.rows.length}`
  );
  ok(
    headerCells.length === metric.columns.length,
    `表格列数与原文不一致（${metric.title}）`,
    `${headerCells.length} vs ${metric.columns.length}`
  );
  metric.columns.forEach((column, ci) => {
    ok(
      headerCells[ci] === column.label,
      `列标题与原文不一致（${metric.title}）`,
      `「${headerCells[ci]}」 vs 「${column.label}」`
    );
  });
  for (const row of metric.rows) {
    for (const column of metric.columns) {
      ok(
        Object.prototype.hasOwnProperty.call(row, column.key),
        `数据行缺少字段（${metric.id}）`,
        column.key
      );
    }
  }
});

/* ---------- 4. 动态分辨率时间轴 ---------- */
for (const chapter of data.chapters) {
  const timeline = chapter.timeline;
  if (!timeline) continue;
  const resolutionIds = new Set((chapter.resolutions ?? []).map((r) => r.id));
  for (const round of timeline.rounds) {
    let cursor = 0;
    let total = 0;
    for (const segment of round.segments) {
      ok(near(segment.start, cursor, 0.001), `第 ${round.round} 轮时间轴不连续`, `${segment.start} vs ${cursor}`);
      ok(segment.end > segment.start, `第 ${round.round} 轮存在无效区间`, `${segment.start}-${segment.end}`);
      ok(resolutionIds.has(segment.resolution), `未知分辨率标识`, segment.resolution);
      total += segment.end - segment.start;
      cursor = segment.end;
    }
    ok(near(cursor, timeline.totalSeconds, 0.001), `第 ${round.round} 轮未落到 ${timeline.totalSeconds} 秒`, String(cursor));
    ok(near(total, timeline.totalSeconds, 0.001), `第 ${round.round} 轮分段总时长有误`, String(total));
  }
}

/* ---------- 5. 指标内部一致性 ---------- */
for (const chapter of data.chapters) {
  for (const metric of chapter.metrics ?? []) {
    if (metric.id !== "resolution-durations") continue;
    for (const row of metric.rows) {
      const sum = row.fhdSeconds + row.qhdPlusSeconds + row.qhdSeconds;
      ok(near(sum, chapter.timeline?.totalSeconds ?? 90, 0.02), `第 ${row.round} 轮分辨率时长合计不等于整轮时长`, String(sum));
    }
  }
}

/* ---------- 6. 影片与图片 ---------- */
for (const chapter of data.chapters) {
  if (chapter.film) {
    const film = chapter.film;
    ok(film.decodedVideoFrames === film.frames, "解码帧数与总帧数不一致");
    ok(film.keyframes < film.frames, "关键帧数不应大于总帧数");
    ok(film.durationSeconds === 90, "影片时长应为 90 秒", String(film.durationSeconds));
    ok(film.droppedFramesSolo === 0, "单独复播的掉帧数应为 0");
  }
  if (chapter.photos) {
    ok(chapter.photos.length === 8, "原片数量应为 8", String(chapter.photos.length));
    const external = new Set((data.externalFiles ?? []).map((file) => file.path));
    for (const photo of chapter.photos) {
      ok(external.has(photo.file), "原片未登记在 externalFiles 中", photo.file);
    }
  }
}

/* ---------- 7. 所有数值都能在原文中找到 ---------- */
const numbers = collectNumbers(data).filter(({ trail }) => !/^schemaVersion/.test(trail));
const missing = numbers.filter(({ value }) => !reportNumbers.has(String(Number(value))));
if (missing.length) {
  const detail = missing
    .slice(0, 12)
    .map(({ value, trail }) => `${trail}=${value}`)
    .join("，");
  errors.push(`data/v19.json 中有 ${missing.length} 个数值在原文找不到：${detail}`);
} else {
  checks += 1;
}

/* ---------- 8. 外部发行文件 ---------- */
const externalHrefs = new Set(
  getTags(html, "a")
    .map((a) => a.href ?? "")
    .filter((href) => /^Asteria-V19-/.test(href))
    .map((href) => href.split("#")[0])
);
for (const href of externalHrefs) {
  ok(
    (data.externalFiles ?? []).some((file) => file.path === href),
    "报告中的外部发行文件未登记",
    href
  );
}
for (const file of data.externalFiles ?? []) {
  ok(externalHrefs.has(file.path), "登记的外部发行文件在报告中未被引用", file.path);
  ok(!exists(path.posix.join("report", file.path)), "外部发行文件不应出现在仓库中", file.path);
}

/* ---------- 输出 ---------- */
const relativeReport = path.relative(ROOT, path.join(ROOT, reportRel));
console.log(`内容校验：${checks} 项检查，${quoted.length} 段原文比对，${numbers.length} 个数值比对`);
if (warnings.length) {
  for (const warning of warnings) console.log(`  提示 ${warning}`);
}
if (errors.length) {
  console.error(`\n发现 ${errors.length} 个问题：`);
  for (const error of errors) console.error(`  ✗ ${error}`);
  process.exitCode = 1;
} else {
  console.log(`  ✓ data/v19.json 与 ${relativeReport} 一致`);
}
