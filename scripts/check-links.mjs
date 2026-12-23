/**
 * 链接与资源校验：确认站内链接、锚点、样式、脚本与文档互相可达，
 * 并确认页面没有任何联网资源依赖。仅使用 Node.js 标准库。
 */
import path from "node:path";
import {
  ROOT,
  exists,
  read,
  walk,
  getTags,
  collectAnchors,
  slugify,
  stripFences,
  listHeadingSlugs,
} from "./lib/util.mjs";

const errors = [];
const warnings = [];
const knownExternal = new Set();
const externalAnchors = new Set();
let checkedLinks = 0;

const ALLOWED_EXTERNAL_HOSTS = new Set([
  "www.solarsystemscope.com",
  "creativecommons.org",
  "www.contributor-covenant.org",
  // 项目自己的 Pages 站点：文档与 README 里的在线阅读入口
  "jbgz001.github.io",
]);
const KNOWN_EXTERNAL = /^Asteria-V19-/;

const anchorCache = new Map();
function anchorsOf(rel) {
  if (!anchorCache.has(rel)) anchorCache.set(rel, collectAnchors(read(rel)));
  return anchorCache.get(rel);
}

function checkFragment(rel, fragment, context) {
  if (!fragment) return;
  const decoded = decodeURIComponent(fragment);
  if (rel.endsWith(".html")) {
    const anchors = anchorsOf(rel);
    if (!anchors.has(decoded)) errors.push(`${context}：目标 ${rel} 中不存在锚点 #${decoded}`);
  } else if (rel.endsWith(".md")) {
    const slugs = listHeadingSlugs(read(rel));
    if (!slugs.has(slugify(decoded)) && !slugs.has(decoded.toLowerCase())) {
      warnings.push(`${context}：${rel} 中未找到 Markdown 标题锚点 #${decoded}`);
    }
  }
}

function checkUrl(fromFile, rawUrl, kind, context) {
  const url = (rawUrl ?? "").trim();
  if (!url) return;
  checkedLinks += 1;

  if (url.startsWith("#")) {
    checkFragment(fromFile, url.slice(1), context);
    return;
  }
  if (/^(data:|mailto:|tel:|javascript:)/i.test(url)) {
    if (kind === "resource" && !/^data:image\//i.test(url)) {
      errors.push(`${context}：不允许的资源地址 ${url.slice(0, 40)}`);
    }
    return;
  }
  if (/^https?:/i.test(url)) {
    let host = "";
    try {
      host = new URL(url).host;
    } catch {
      errors.push(`${context}：无法解析的地址 ${url}`);
      return;
    }
    if (kind === "resource") {
      errors.push(`${context}：资源引用了网络地址 ${url}（站点要求零联网依赖）`);
    } else if (ALLOWED_EXTERNAL_HOSTS.has(host)) {
      externalAnchors.add(url);
    } else {
      warnings.push(`${context}：外部链接 ${url} 未在允许清单中`);
    }
    return;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) {
    warnings.push(`${context}：未知协议 ${url}`);
    return;
  }

  const hashIndex = url.indexOf("#");
  const rawPath = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const fragment = hashIndex >= 0 ? url.slice(hashIndex + 1) : "";
  let target = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), decodeURIComponent(rawPath)));
  target = target.replace(/^\.\//, "");
  if (rawPath.endsWith("/")) target = path.posix.join(target, "index.html");

  if (!exists(target)) {
    if (KNOWN_EXTERNAL.test(path.posix.basename(target))) {
      knownExternal.add(path.posix.basename(target));
      return;
    }
    errors.push(`${context}：找不到目标 ${target}`);
    return;
  }
  if (fragment) checkFragment(target, fragment, context);
}

const htmlFiles = ["index.html", ...walk("report", (f) => f.endsWith(".html"))];
for (const file of htmlFiles) {
  const html = read(file);
  for (const a of getTags(html, "a")) checkUrl(file, a.href, "link", `${file} <a>`);
  for (const tag of ["img", "script", "iframe", "source", "video", "audio", "track"]) {
    for (const attrs of getTags(html, tag)) {
      if (attrs.src) checkUrl(file, attrs.src, "resource", `${file} <${tag}>`);
      if (attrs.poster) checkUrl(file, attrs.poster, "resource", `${file} <${tag} poster>`);
      if (attrs.srcset) {
        for (const part of attrs.srcset.split(",")) {
          checkUrl(file, part.trim().split(/\s+/)[0], "resource", `${file} <${tag} srcset>`);
        }
      }
    }
  }
  for (const attrs of getTags(html, "link")) {
    if (!attrs.href) continue;
    const rel = (attrs.rel ?? "").toLowerCase();
    checkUrl(file, attrs.href, "resource", `${file} <link rel="${rel}">`);
  }
}

const cssFiles = walk("assets", (f) => f.endsWith(".css"));
for (const file of cssFiles) {
  const css = read(file);
  if (/@import\s+(url\()?["']?https?:/i.test(css)) {
    errors.push(`${file}：样式表存在远程 @import`);
  }
  for (const match of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)) {
    checkUrl(file, match[1], "resource", `${file} url()`);
  }
}

const mdFiles = [
  "README.md",
  "CONTRIBUTING.md",
  "CODE_OF_CONDUCT.md",
  "SECURITY.md",
  ...walk("docs", (f) => f.endsWith(".md")),
];
for (const file of mdFiles) {
  if (!exists(file)) {
    errors.push(`缺少文档 ${file}`);
    continue;
  }
  const md = stripFences(read(file));
  for (const match of md.matchAll(/\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g)) {
    checkUrl(file, match[1], "link", `${file} Markdown`);
  }
}

const data = JSON.parse(read("data/v19.json"));
const missingInData = [...knownExternal].filter(
  (name) => !data.externalFiles.some((file) => file.path === name)
);
if (missingInData.length) {
  errors.push(`外部发行文件未登记在 data/v19.json：${missingInData.join("，")}`);
}

console.log(
  `链接校验：${htmlFiles.length} 个 HTML、${cssFiles.length} 个样式表、${mdFiles.length} 份文档，共 ${checkedLinks} 条引用`
);
console.log(
  `  已知外部发行文件 ${knownExternal.size} 个（未收录，报告内保持原链接）；外部署名链接 ${externalAnchors.size} 条`
);
if (warnings.length) {
  for (const warning of warnings) console.log(`  提示 ${warning}`);
}
if (errors.length) {
  console.error(`\n发现 ${errors.length} 个问题：`);
  for (const error of errors) console.error(`  ✗ ${error}`);
  process.exitCode = 1;
} else {
  console.log("  ✓ 站内链接、锚点与资源全部可达，未发现联网依赖");
}
