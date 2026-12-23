/**
 * 共创链路校验：确认「共创台」不是一张示意图。
 *  1. data/bundle.js 与源文件同步（离线数据包没有过期）；
 *  2. data/community.json 通过 assets/js/rules.js 的全部规则；
 *  3. 现有文档的每个小节都通过同一套文档规则；
 *  4. 补丁生成与回放自洽（unified diff 能还原编辑后的文件）；
 *  5. 首页、报告与共创台的入口互相接得上。
 * 仅使用 Node.js 标准库；浏览器里跑的是同一个 rules.js。
 */
import fs from "node:fs";
import vm from "node:vm";
import { read, exists, getTags, walk } from "./lib/util.mjs";
import { buildBundle, renderBundleCode, BUNDLE_FILE, DOC_FILES } from "./build-bundle.mjs";

const errors = [];
const warnings = [];
let checks = 0;

function ok(condition, message, detail) {
  checks += 1;
  if (!condition) errors.push(detail ? `${message}：${detail}` : message);
  return condition;
}

/* ---------- 加载浏览器脚本（与页面相同的经典脚本语义） ---------- */
const sandbox = { URL, console };
vm.createContext(sandbox);
for (const file of ["assets/js/rules.js", "assets/js/diff.js", "assets/js/config.js"]) {
  vm.runInContext(read(file), sandbox, { filename: file });
}
const R = sandbox.AsteriaRules;
const D = sandbox.AsteriaDiff;
const CONFIG = sandbox.ASTERIA_CONFIG;
ok(Boolean(R && D && CONFIG), "共创脚本应能被经典脚本方式加载");

const v19 = JSON.parse(read("data/v19.json"));
const communityText = read("data/community.json");
const community = JSON.parse(communityText);
const bundle = buildBundle().payload;

const ctx = {
  chapters: v19.chapters.map((chapter) => ({ id: chapter.id, title: chapter.title, number: chapter.number })),
  v19,
  reportNumbers: bundle.reportNumbers,
  files: bundle.files,
  allowedHosts: [String(CONFIG.repo.owner).toLowerCase() + ".github.io"],
};

/* ---------- 1. 离线数据包 ---------- */
const bundleCode = renderBundleCode(bundle);
ok(exists(BUNDLE_FILE), "离线数据包缺失", BUNDLE_FILE);
if (exists(BUNDLE_FILE)) {
  ok(read(BUNDLE_FILE) === bundleCode, "data/bundle.js 已过期，请运行 node scripts/build-bundle.mjs");
}
ok(bundle.docs.length === DOC_FILES.length, "数据包里的文档数量不对", String(bundle.docs.length));
ok(
  bundle.reportNumbers.length > 100,
  "数据包里的原文数值太少，可能没有读到报告正文",
  String(bundle.reportNumbers.length)
);

/* ---------- 2. 社区层规则 ---------- */
const communityIssues = R.validateCommunity(community, ctx);
const communityErrors = communityIssues.filter((issue) => issue.level === "error");
ok(communityErrors.length === 0, "data/community.json 未通过规则", communityErrors.slice(0, 4).map((i) => i.message).join("；"));
communityIssues
  .filter((issue) => issue.level !== "error")
  .forEach((issue) => warnings.push(`社区层提示：${issue.message}`));

/* ---------- 3. 文档规则 ---------- */
let docSections = 0;
let docWarnings = 0;
for (const path of DOC_FILES) {
  const text = read(path);
  for (const section of R.splitSections(text)) {
    docSections += 1;
    const issues = R.validateDocSection({ path, heading: section.heading, body: section.body }, ctx);
    const bad = issues.filter((issue) => issue.level === "error");
    ok(
      bad.length === 0,
      `文档小节未通过规则（${path} · ${section.heading}）`,
      bad.slice(0, 3).map((issue) => issue.message).join("；")
    );
    docWarnings += issues.filter((issue) => issue.level !== "error").length;
  }
}
if (docWarnings) warnings.push(`文档样式提示 ${docWarnings} 条（不阻塞提交）`);

/* ---------- 4. 规则必须真的会拦截 ---------- */
const badNote = JSON.parse(communityText);
badNote.chapters.performance.notes.push({ id: "x", kind: "note", text: "", author: "" });
ok(
  R.validateCommunity(badNote, ctx).some((issue) => issue.level === "error"),
  "规则没有拦住空说明"
);

const badErrata = JSON.parse(communityText);
badErrata.chapters.performance.errata.push({
  id: "fix-wrong",
  path: "chapters[0].metrics[0].rows[0].durationSeconds",
  from: 1,
  to: 2,
  reason: "自检用的错误原值",
  evidence: "report/v19.html#performance",
  status: "proposed",
});
ok(
  R.validateCommunity(badErrata, ctx).some((issue) => issue.code === "from-mismatch"),
  "规则没有核对勘误原值"
);

const badDoc = R.validateDocSection(
  { path: "docs/04-roadmap.md", heading: "自检", body: "看 [外链](https://example.com/x) 与 <script>alert(1)</script>" },
  ctx
);
ok(
  badDoc.some((issue) => issue.code === "doc-external") && badDoc.some((issue) => issue.code === "doc-html"),
  "文档规则没有拦住外链或内联脚本"
);

/* ---------- 5. 补丁生成与回放 ---------- */
const draftCommunity = JSON.parse(communityText);
draftCommunity.chapters.performance.notes.push({
  id: "note-selfcheck",
  kind: "note",
  text: "自检用的一条说明，用来确认补丁可以被回放。",
  author: "@selfcheck",
});
const communityAfter = JSON.stringify(draftCommunity, null, 2) + "\n";
const communityPatch = D.unified("data/community.json", communityText, communityAfter);
ok(communityPatch.includes("--- a/data/community.json"), "社区层补丁缺少文件头");
ok(communityPatch.split("\n")[2].startsWith("@@ -"), "社区层补丁缺少 hunk 头");
const replayedCommunity = D.apply(communityPatch, { "data/community.json": communityText });
ok(
  replayedCommunity["data/community.json"] === communityAfter,
  "社区层补丁回放结果与编辑内容不一致"
);

const docPath = "docs/04-roadmap.md";
const docBefore = read(docPath);
const firstItem = docBefore.split("\n").find((line) => line.startsWith("- "));
ok(Boolean(firstItem), "路线图里找不到可用于自检的列表项");
const docAfter = firstItem ? docBefore.replace(firstItem, `${firstItem}\n- 自检插入的一行（不应真的提交）。`) : docBefore;
const docPatch = D.unified(docPath, docBefore, docAfter);
const replayedDoc = D.apply(docPatch, { [docPath]: docBefore });
ok(replayedDoc[docPath] === docAfter, "文档补丁回放结果与编辑内容不一致");
ok(D.stats(docPatch).added === 1, "文档补丁的新增行数应为 1", String(D.stats(docPatch).added));

/* ---------- 6. 站点入口 ---------- */
const workbench = read("workbench.html");
for (const script of [
  "assets/js/config.js",
  "assets/js/rules.js",
  "assets/js/diff.js",
  "data/bundle.js",
  "assets/js/workbench.js",
]) {
  ok(workbench.includes(script), "共创台缺少脚本引用", script);
}
for (const chapter of v19.chapters) {
  ok(workbench.includes(`id="${chapter.id}"`), "共创台缺少章节锚点", chapter.id);
  ok(
    read("index.html").includes(`href="workbench.html#${chapter.id}"`),
    "首页缺少「改进这一章」入口",
    chapter.id
  );
  ok(
    read("report/v19.html").includes(`href="../workbench.html#${chapter.id}"`),
    "报告页缺少「改进这一章」入口",
    chapter.id
  );
}
for (const path of DOC_FILES) {
  const id = path.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  ok(workbench.includes(`id="${id}"`), "共创台缺少文档锚点", `${path} → #${id}`);
}

const htmlFiles = ["index.html", "workbench.html", ...walk("report", (file) => file.endsWith(".html"))];
for (const file of htmlFiles) {
  const html = read(file);
  ok(!/https?:\/\/github\.com/i.test(html), `${file} 硬编码了 GitHub 地址，应统一走 assets/js/config.js`);
  const anchors = getTags(html, "a").map((tag) => tag.href || "");
  ok(
    anchors.every((href) => !/^https?:/i.test(href) || /solarsystemscope|creativecommons|contributor-covenant/i.test(href)),
    `${file} 的链接里出现了未登记的外站`
  );
}

ok(typeof CONFIG.repoUrl === "function", "config.js 应提供 repoUrl()");
ok(
  /^https:\/\/github\.com\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(CONFIG.repoUrl()),
  "config.js 拼接的仓库地址格式不对",
  CONFIG.repoUrl()
);
ok(
  !CONFIG.isPlaceholder(),
  "仓库地址仍是占位值，请在 assets/js/config.js 填写真实的 owner 与仓库名"
);

/* ---------- 输出 ---------- */
console.log(
  `共创校验：${checks} 项检查，${docSections} 个文档小节，${bundle.docs.length} 份文档，${bundle.files.length} 个文件`
);
if (warnings.length) {
  for (const warning of warnings.slice(0, 6)) console.log(`  提示 ${warning}`);
}
if (errors.length) {
  console.error(`\n发现 ${errors.length} 个问题：`);
  for (const error of errors) console.error(`  ✗ ${error}`);
  process.exitCode = 1;
} else {
  console.log("  ✓ 社区层、文档规则与补丁回放全部一致");
}
