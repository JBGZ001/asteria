/**
 * 生成离线数据包 data/bundle.js：把结构化数据、社区层与文档正文打包成一个经典脚本，
 * 让共创台在 file:// 下也能读写数据，不需要 fetch、不需要服务器。
 *
 * 用法：
 *   node scripts/build-bundle.mjs          写入 data/bundle.js
 *   node scripts/build-bundle.mjs --check  只比对，不写入（供校验脚本使用）
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT, read, walk, htmlToText, attributeText, numericSet } from "./lib/util.mjs";

export const BUNDLE_FILE = "data/bundle.js";
export const DOC_FILES = [
  "README.md",
  "CONTRIBUTING.md",
  ...walk("docs", (file) => file.endsWith(".md")),
];

const HEADER = `/* 自动生成，请勿手改：node scripts/build-bundle.mjs
   内容来自 data/v19.json、data/community.json、README.md、CONTRIBUTING.md 与 docs/*.md。
   共创台在 file:// 下无法 fetch，因此把只读数据与文档正文预先打包成经典脚本。 */`;

function docTitle(text, fallback) {
  const heading = /^#\s+(.+)$/m.exec(text);
  return heading ? heading[1].trim() : fallback;
}

export function renderBundleCode(payload) {
  return `${HEADER}\nwindow.ASTERIA_BUNDLE = ${JSON.stringify(payload)};\n`;
}

export function buildBundle() {
  const v19 = JSON.parse(read("data/v19.json"));
  const communityText = read("data/community.json");
  const reportHtml = read("report/v19.html");
  const numbers = [...numericSet(htmlToText(reportHtml) + " " + attributeText(reportHtml))].sort();

  const docs = DOC_FILES.map((rel) => {
    const text = read(rel);
    return { path: rel, title: docTitle(text, rel), text };
  });

  const files = walk(".", () => true)
    .map((rel) => rel.replace(/^\.\//, ""))
    .filter((rel) => rel !== BUNDLE_FILE)
    .sort();

  const payload = {
    schemaVersion: "1.0.0",
    sources: {
      report: "report/v19.html",
      data: "data/v19.json",
      community: "data/community.json",
      docs: DOC_FILES
    },
    reportNumbers: numbers,
    v19,
    communityText,
    docs,
    files
  };

  const code = renderBundleCode(payload);
  return { code, payload };
}

function main() {
  const check = process.argv.includes("--check");
  const { code, payload } = buildBundle();
  const target = path.join(ROOT, BUNDLE_FILE);
  const bytes = Buffer.byteLength(code, "utf8");

  if (check) {
    const current = fs.existsSync(target) ? fs.readFileSync(target, "utf8") : "";
    if (current !== code) {
      console.error(`${BUNDLE_FILE} 与源文件不一致，请运行 node scripts/build-bundle.mjs`);
      process.exit(1);
    }
    console.log(
      `  ✓ ${BUNDLE_FILE} 与源文件同步（${payload.docs.length} 份文档、${payload.reportNumbers.length} 个原文数值、${payload.files.length} 个文件）`
    );
    return;
  }

  fs.writeFileSync(target, code);
  console.log(
    `已写入 ${BUNDLE_FILE}：${(bytes / 1024).toFixed(1)} KB，` +
      `${payload.docs.length} 份文档、${payload.reportNumbers.length} 个原文数值、${payload.files.length} 个文件`
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main();
}
