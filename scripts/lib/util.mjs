/**
 * 校验脚本共用的工具函数。仅使用 Node.js 标准库，无需安装依赖。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** 仓库根目录（scripts/lib/ 上两级）。 */
export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

export function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

export function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

export function toRel(abs) {
  return path.relative(ROOT, abs).split(path.sep).join("/");
}

export function walk(dir, filter, out = []) {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) walk(rel, filter, out);
    else if (filter(rel)) out.push(rel);
  }
  return out;
}

export function collapse(text) {
  return text.replace(/\s+/g, " ").trim();
}

const ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  middot: "·",
  times: "×",
  rarr: "→",
  hellip: "…",
  copy: "©",
};

/** 把 HTML 转成纯文本：去掉脚本、样式、内嵌图片数据与标签。 */
export function htmlToText(html) {
  return collapse(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/base64,[A-Za-z0-9+/=\s]+/g, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&([a-z]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? m)
      .replace(/&#(\d+);/g, (m, code) => String.fromCodePoint(Number(code)))
      .replace(/&#x([0-9a-f]+);/gi, (m, code) => String.fromCodePoint(parseInt(code, 16)))
  );
}

/** 取出标签上的可读属性文本（title、aria-label、alt），用于比对图表中的时刻标注。 */
export function attributeText(html, names = ["title", "aria-label", "alt"]) {
  const values = [];
  const re = new RegExp(`(?:${names.join("|")})="([^"]*)"`, "gi");
  let match;
  while ((match = re.exec(html))) values.push(match[1]);
  return values.join(" ");
}

/** 取出某个标签的全部属性，例如 getTags(html, "a")。 */
export function getTags(html, tagName) {
  const tags = [];
  const re = new RegExp(`<${tagName}\\b([^>]*)>`, "gi");
  let match;
  while ((match = re.exec(html))) {
    const attrs = {};
    const attrRe = /([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g;
    let attr;
    while ((attr = attrRe.exec(match[1]))) {
      attrs[attr[1].toLowerCase()] = attr[3] ?? attr[4] ?? "";
    }
    tags.push(attrs);
  }
  return tags;
}

/** 收集页面里所有 id 与 name 锚点。 */
export function collectAnchors(html) {
  const ids = new Set();
  for (const tag of ["a", "div", "section", "span", "main", "details", "h1", "h2", "h3", "table"]) {
    for (const attrs of getTags(html, tag)) {
      if (attrs.id) ids.add(attrs.id);
      if (attrs.name) ids.add(attrs.name);
    }
  }
  return ids;
}

/** 把标题转成 GitHub 风格的锚点，用于 Markdown 标题校验。 */
export function slugify(heading) {
  return heading
    .replace(/`|\*|_|\[|\]|\(|\)|#|:|\.|,|，|。|、|：|；|！|？|「|」|《|》/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
}

/** 去掉 Markdown 的围栏代码块，避免把示例链接当成真实链接。 */
export function stripFences(md) {
  return md.replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, "");
}

export function listHeadingSlugs(md) {
  const slugs = new Set();
  for (const line of md.split("\n")) {
    const m = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (m) slugs.add(slugify(m[2]));
  }
  return slugs;
}

/**
 * 从文本中提取数值并归一化（例如 "11,520" -> "11520"、"34.0" -> "34"），
 * 用于确认 JSON 里的每个数字都能在原文中找到。
 */
export function numericSet(text) {
  const set = new Set();
  const cleaned = text.replace(/(?<=\d),(?=\d{3}\b)/g, "");
  for (const m of cleaned.matchAll(/-?\d+(?:\.\d+)?/g)) {
    set.add(String(Number(m[0])));
  }
  return set;
}

export function collectNumbers(value, out = [], trail = "") {
  if (typeof value === "number" && Number.isFinite(value)) {
    out.push({ value, trail });
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => collectNumbers(item, out, `${trail}[${i}]`));
  } else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      collectNumbers(item, out, trail ? `${trail}.${key}` : key);
    }
  }
  return out;
}
