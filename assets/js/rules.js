/* 共创规则：浏览器与 Node 共用同一份实现。
   - 浏览器：workbench.html 以 <script> 引入，规则实时运行在本地。
   - Node：scripts/check-cocreation.mjs 用 node:vm 加载同一个文件，复核社区层数据。
   这里只有纯函数：不读写存储、不发请求、不依赖 DOM。 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module && module.exports) module.exports = api;
  if (root) root.AsteriaRules = api;
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var LIMITS = {
    noteMin: 8,
    noteMax: 600,
    reasonMin: 10,
    reasonMax: 600,
    evidenceMax: 240,
    termMin: 2,
    termMax: 24,
    definitionMin: 8,
    definitionMax: 240,
    authorMax: 32,
    docLineMax: 200
  };

  /* 文档层允许出现的外链域名：仅用于原始署名，不参与渲染。 */
  var ALLOWED_EXTERNAL_HOSTS = [
    "www.solarsystemscope.com",
    "creativecommons.org",
    "www.contributor-covenant.org"
  ];

  var PLACEHOLDERS = ["TODO", "FIXME", "XXX", "待补", "待定", "占位文本", "此处补充"];

  function makeIssue(level, code, at, message) {
    return { level: level, code: code, at: at || null, message: message };
  }

  function collapse(text) {
    return String(text == null ? "" : text).replace(/\s+/g, " ").trim();
  }

  function length(text) {
    return Array.from(String(text == null ? "" : text)).length;
  }

  function hasPlaceholder(text) {
    var upper = String(text || "").toUpperCase();
    return PLACEHOLDERS.some(function (word) {
      return upper.indexOf(word.toUpperCase()) >= 0;
    });
  }

  /** 把文本里的数值归一化成字符串集合，规则与 scripts/lib/util.mjs 的 numericSet 一致。 */
  function numberTokens(text) {
    var tokens = [];
    var cleaned = String(text || "").replace(/(\d),(?=\d{3}\b)/g, "$1");
    var re = /-?\d+(?:\.\d+)?/g;
    var match;
    while ((match = re.exec(cleaned))) {
      var value = Number(match[0]);
      if (!Number.isFinite(value)) continue;
      if (Math.abs(value) < 10) continue;
      tokens.push(String(value));
    }
    return tokens;
  }

  function toSet(list) {
    var set = Object.create(null);
    (list || []).forEach(function (item) {
      set[String(item)] = true;
    });
    return set;
  }

  /** 把文档里的相对链接解析成仓库内路径，用于核对文件是否存在。 */
  function resolvePath(basePath, href) {
    if (!href) return "";
    var parts = String(basePath || "").split("/").slice(0, -1);
    href.split("/").forEach(function (segment) {
      if (!segment || segment === ".") return;
      if (segment === "..") {
        parts.pop();
        return;
      }
      parts.push(segment);
    });
    return parts.join("/");
  }

  /** 按 "chapters[0].metrics[0].rows[0].p95Ms" 取值，供勘误提案核对原值。 */
  function getByPath(data, path) {
    if (!path || typeof path !== "string") return { ok: false };
    var tokens = path
      .replace(/\[(\d+)\]/g, ".$1")
      .split(".")
      .filter(Boolean);
    var cursor = data;
    for (var i = 0; i < tokens.length; i += 1) {
      if (cursor === null || typeof cursor !== "object") return { ok: false };
      if (!Object.prototype.hasOwnProperty.call(cursor, tokens[i])) return { ok: false };
      cursor = cursor[tokens[i]];
    }
    return { ok: true, value: cursor };
  }

  function checkPlainText(text, at, issues, options) {
    options = options || {};
    var value = String(text == null ? "" : text);
    var trimmed = value.trim();
    var min = options.min == null ? LIMITS.noteMin : options.min;
    var max = options.max == null ? LIMITS.noteMax : options.max;
    var label = options.label || "正文";

    if (!trimmed) {
      issues.push(makeIssue("error", "empty", at, label + "不能为空"));
      return false;
    }
    if (length(trimmed) < min) {
      issues.push(makeIssue("error", "too-short", at, label + "太短，至少 " + min + " 个字"));
    }
    if (length(trimmed) > max) {
      issues.push(makeIssue("error", "too-long", at, label + "太长，最多 " + max + " 个字"));
    }
    if (/<[a-zA-Z/][^>]*>/.test(value)) {
      issues.push(makeIssue("error", "html", at, label + "里不要写 HTML 标签，纯文本即可"));
    }
    if (hasPlaceholder(value)) {
      issues.push(makeIssue("error", "placeholder", at, label + "里还有待补占位内容"));
    }
    if (/^\s|\s$/.test(value)) {
      issues.push(makeIssue("warn", "padding", at, label + "首尾有多余空白"));
    }
    return trimmed.length > 0;
  }

  function checkNumbers(text, at, issues, ctx) {
    var known = toSet((ctx && ctx.reportNumbers) || []);
    var unknown = [];
    numberTokens(text).forEach(function (token) {
      if (!known[token] && unknown.indexOf(token) < 0) unknown.push(token);
    });
    if (unknown.length) {
      issues.push(
        makeIssue(
          "warn",
          "number-source",
          at,
          "数值 " + unknown.join("、") + " 未出现在验收记录里，请在正文中说明它来自哪里"
        )
      );
    }
  }

  /* ---------- 社区层：data/community.json ---------- */

  function validateCommunity(community, ctx) {
    var issues = [];
    var chapterIds = ((ctx && ctx.chapters) || []).map(function (chapter) {
      return chapter.id;
    });
    var seenNoteIds = Object.create(null);

    if (!community || typeof community !== "object") {
      issues.push(makeIssue("error", "community-missing", null, "找不到社区层数据"));
      return issues;
    }
    if (community.schemaVersion !== "1.0.0") {
      issues.push(makeIssue("error", "schema-version", null, "schemaVersion 必须是 1.0.0"));
    }
    if (!collapse(community.policy)) {
      issues.push(makeIssue("warn", "policy-missing", null, "建议保留 policy 字段，说明记录层为何不可改"));
    }

    var chapters = community.chapters || {};
    Object.keys(chapters).forEach(function (chapterId) {
      var at = { scope: "community", chapter: chapterId };
      if (chapterIds.indexOf(chapterId) < 0) {
        issues.push(makeIssue("error", "unknown-chapter", at, "「" + chapterId + "」不是验收记录里的章节"));
        return;
      }
      var entry = chapters[chapterId] || {};
      Object.keys(entry).forEach(function (key) {
        if (["notes", "errata"].indexOf(key) < 0) {
          issues.push(makeIssue("warn", "unknown-key", at, "章节里出现了未定义的字段 " + key));
        }
      });

      var notes = Array.isArray(entry.notes) ? entry.notes : [];
      notes.forEach(function (note, index) {
        var noteAt = { scope: "community", chapter: chapterId, kind: "note", index: index };
        note = note || {};
        var id = String(note.id || "");
        if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(id)) {
          issues.push(makeIssue("error", "id-format", noteAt, "标识需为 3–40 位小写字母、数字或连字符"));
        } else if (seenNoteIds[id]) {
          issues.push(makeIssue("error", "id-duplicate", noteAt, "标识 " + id + " 与另一条说明重复"));
        } else {
          seenNoteIds[id] = true;
        }
        if (["note", "context", "question"].indexOf(note.kind) < 0) {
          issues.push(makeIssue("error", "kind", noteAt, "类型只能是 note、context 或 question"));
        }
        checkPlainText(note.text, noteAt, issues, { label: "说明" });
        checkNumbers(note.text, noteAt, issues, ctx);
        var author = String(note.author || "");
        if (!/^@?[\w\u4e00-\u9fa5.-]{2,32}$/.test(author)) {
          issues.push(makeIssue("error", "author", noteAt, "署名为 2–32 位字母、数字、汉字、点或连字符"));
        }
      });

      var errata = Array.isArray(entry.errata) ? entry.errata : [];
      errata.forEach(function (item, index) {
        var errataAt = { scope: "community", chapter: chapterId, kind: "errata", index: index };
        item = item || {};
        if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(String(item.id || ""))) {
          issues.push(makeIssue("error", "id-format", errataAt, "勘误标识需为 3–40 位小写字母、数字或连字符"));
        }
        if (item.status !== "proposed") {
          issues.push(makeIssue("error", "status", errataAt, "勘误状态只能是 proposed（由维护者在记录修订中处理）"));
        }
        var found = getByPath((ctx && ctx.v19) || {}, item.path);
        if (!found.ok) {
          issues.push(makeIssue("error", "path", errataAt, "路径 " + (item.path || "（空）") + " 在 data/v19.json 中不存在"));
        } else {
          var current = found.value;
          var same = typeof current === "number"
            ? typeof item.from === "number" && Math.abs(current - item.from) < 1e-9
            : String(current) === String(item.from);
          if (typeof current !== "number" && typeof current !== "string") {
            issues.push(makeIssue("error", "path-type", errataAt, "该路径指向的不是单个数值或文本"));
          } else if (!same) {
            issues.push(
              makeIssue("error", "from-mismatch", errataAt, "原值与当前数据不一致，应为「" + current + "」")
            );
          }
          if (typeof current === "number" && typeof item.to !== "number") {
            issues.push(makeIssue("error", "to-type", errataAt, "建议值应为数值"));
          }
          if (typeof current === "string" && typeof item.to !== "string") {
            issues.push(makeIssue("error", "to-type", errataAt, "建议值应为文本"));
          }
          if (same && String(item.from) === String(item.to)) {
            issues.push(makeIssue("error", "no-change", errataAt, "建议值与原值相同，没有提出改动"));
          }
        }
        checkPlainText(item.reason, errataAt, issues, {
          label: "依据说明",
          min: LIMITS.reasonMin,
          max: LIMITS.reasonMax
        });
        var evidence = String(item.evidence || "").trim();
        if (!evidence) {
          issues.push(makeIssue("error", "evidence", errataAt, "勘误需要给出原文位置或证据"));
        } else if (length(evidence) > LIMITS.evidenceMax) {
          issues.push(makeIssue("error", "evidence-long", errataAt, "证据位置太长了"));
        } else if (/^https?:/i.test(evidence)) {
          issues.push(makeIssue("warn", "evidence-external", errataAt, "外链证据请在 PR 里说明能否公开访问"));
        } else if (evidence.charAt(0) === "/") {
          issues.push(makeIssue("error", "evidence-absolute", errataAt, "证据请写仓库内的相对路径"));
        }
      });
    });

    var glossary = Array.isArray(community.glossary) ? community.glossary : [];
    var seenTerms = Object.create(null);
    glossary.forEach(function (entry, index) {
      var at = { scope: "community", kind: "glossary", index: index };
      entry = entry || {};
      var term = collapse(entry.term);
      if (length(term) < LIMITS.termMin || length(term) > LIMITS.termMax) {
        issues.push(makeIssue("error", "term", at, "术语需为 " + LIMITS.termMin + "–" + LIMITS.termMax + " 个字"));
      } else if (seenTerms[term]) {
        issues.push(makeIssue("error", "term-duplicate", at, "术语「" + term + "」重复"));
      } else {
        seenTerms[term] = true;
      }
      checkPlainText(entry.definition, at, issues, {
        label: "释义",
        min: LIMITS.definitionMin,
        max: LIMITS.definitionMax
      });
      checkNumbers(entry.definition, at, issues, ctx);
    });

    return issues;
  }

  /* ---------- 文档层：docs/*.md 的单个小节 ---------- */

  /** 按二级标题切小节：返回 { heading, bodyStart, bodyEnd, body }。
      代码块里的 ## 不算标题；文首第一个 # 标题视为文档名，不进正文。 */
  function splitSections(text) {
    var value = String(text == null ? "" : text);
    var lines = value.split("\n");
    var offset = 0;
    var inFence = false;
    var headings = [];
    for (var i = 0; i < lines.length; i += 1) {
      var line = lines[i];
      var start = offset;
      offset += line.length + 1;
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      var match = /^##\s+(.+?)\s*$/.exec(line);
      if (match) headings.push({ heading: match[1].trim(), titleStart: start, bodyStart: offset });
    }

    var masthead = /^#\s+.*(?:\n|$)/.exec(value);
    var mastheadEnd = masthead ? masthead[0].length : 0;

    if (!headings.length) {
      return [{ heading: "正文", bodyStart: mastheadEnd, bodyEnd: value.length, body: value.slice(mastheadEnd) }];
    }

    var sections = [];
    if (headings[0].titleStart > mastheadEnd && value.slice(mastheadEnd, headings[0].titleStart).trim()) {
      sections.push({
        heading: "文首说明",
        bodyStart: mastheadEnd,
        bodyEnd: headings[0].titleStart,
        body: value.slice(mastheadEnd, headings[0].titleStart)
      });
    }
    headings.forEach(function (item, index) {
      var end = index + 1 < headings.length ? headings[index + 1].titleStart : value.length;
      sections.push({
        heading: item.heading,
        bodyStart: item.bodyStart,
        bodyEnd: end,
        body: value.slice(item.bodyStart, end)
      });
    });
    return sections;
  }

  function checkDocBody(body, at, issues, ctx) {
    var text = String(body == null ? "" : body);
    var lines = text.split("\n");
    if (!text.trim()) {
      issues.push(makeIssue("error", "doc-empty", at, "小节正文不能为空"));
      return;
    }
    if (/\t/.test(text)) {
      issues.push(makeIssue("error", "doc-tab", at, "文档里用空格缩进，不要用制表符"));
    }

    var trailing = 0;
    var longLines = [];
    var headingLines = [];
    var prose = [];
    var inFence = false;

    lines.forEach(function (line, index) {
      if (/^\s*(```|~~~)/.test(line)) {
        inFence = !inFence;
        return;
      }
      if (inFence) return;
      if (/[ \t]+$/.test(line)) trailing += 1;
      if (length(line) > LIMITS.docLineMax) longLines.push(index + 1);
      if (/^#{1,2}\s/.test(line)) headingLines.push(index + 1);
      prose.push(line.replace(/`[^`]*`/g, " "));
    });

    var visible = prose.join("\n");

    if (trailing) {
      issues.push(makeIssue("warn", "doc-trailing", at, "有 " + trailing + " 行末尾多了空格"));
    }
    if (longLines.length) {
      issues.push(
        makeIssue("warn", "doc-long-line", at, "第 " + longLines.slice(0, 4).join("、") + " 行超过 " + LIMITS.docLineMax + " 字，建议换行")
      );
    }
    if (headingLines.length) {
      issues.push(makeIssue("error", "doc-heading", at, "小节正文不要新增一级或二级标题，层级由文档结构维护"));
    }
    if (/<\/?(script|style|iframe|link|object)\b/i.test(visible)) {
      issues.push(makeIssue("error", "doc-html", at, "文档里不要嵌入脚本、样式或框架标签"));
    }
    if (/\son[a-z]+\s*=\s*["']/i.test(visible)) {
      issues.push(makeIssue("error", "doc-handler", at, "文档里不要写内联事件属性"));
    }
    if (hasPlaceholder(visible)) {
      issues.push(makeIssue("error", "doc-placeholder", at, "文档里还有待补占位内容"));
    }

    var linkRe = /\[[^\]]*\]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/g;
    var files = toSet((ctx && ctx.files) || []);
    var extraHosts = (ctx && ctx.allowedHosts) || [];
    var match;
    while ((match = linkRe.exec(visible))) {
      var href = match[1];
      if (/^(mailto:|tel:|#)/i.test(href)) continue;
      if (/^https?:/i.test(href)) {
        var host = "";
        try {
          host = new URL(href).host;
        } catch (error) {
          host = "";
        }
        if (!isAllowedHost(host, extraHosts)) {
          issues.push(
            makeIssue("error", "doc-external", at, "文档层不接受该外链（" + (host || href) + "），站点要求零联网依赖")
          );
        }
        continue;
      }
      if (href.charAt(0) === "/") {
        issues.push(makeIssue("error", "doc-absolute", at, "链接请使用相对路径：" + href));
        continue;
      }
      var target = resolvePath(at.path, href.split("#")[0]);
      if (target && Object.keys(files).length && !files[target]) {
        issues.push(makeIssue("warn", "doc-relative", at, "相对链接 " + href + " 未在仓库文件清单中"));
      }
    }

    checkNumbers(visible, at, issues, ctx);
  }

  /** 允许的外链：原始署名、项目自己的 Pages 站点（由调用方传入），以及本地预览用的 localhost。 */
  function isAllowedHost(host, extra) {
    if (ALLOWED_EXTERNAL_HOSTS.indexOf(host) >= 0) return true;
    if ((extra || []).indexOf(host) >= 0) return true;
    var name = String(host || "").split(":")[0];
    return name === "localhost" || name === "127.0.0.1";
  }

  function validateDocSection(doc, ctx) {
    var issues = [];
    var at = { scope: "doc", path: doc.path, heading: doc.heading || "" };
    checkDocBody(doc.body, at, issues, ctx);
    return issues;
  }

  /** 汇总一份草稿：社区层 + 若干文档小节。 */
  function validateDraft(draft, ctx) {
    var issues = validateCommunity(draft.community, ctx);
    (draft.docs || []).forEach(function (doc) {
      issues = issues.concat(validateDocSection(doc, ctx));
    });
    return summarize(issues);
  }

  function summarize(issues) {
    var errors = 0;
    var warnings = 0;
    issues.forEach(function (item) {
      if (item.level === "error") errors += 1;
      else warnings += 1;
    });
    return { issues: issues, errors: errors, warnings: warnings, ok: errors === 0 };
  }

  return {
    LIMITS: LIMITS,
    ALLOWED_EXTERNAL_HOSTS: ALLOWED_EXTERNAL_HOSTS,
    collapse: collapse,
    length: length,
    numberTokens: numberTokens,
    getByPath: getByPath,
    splitSections: splitSections,
    validateCommunity: validateCommunity,
    validateDocSection: validateDocSection,
    validateDraft: validateDraft,
    summarize: summarize
  };
}));
