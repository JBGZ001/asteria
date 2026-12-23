/* 共创台：在浏览器里编辑社区层与文档小节，实时校验，生成补丁与 PR 描述。
   依赖：assets/js/config.js、assets/js/rules.js、assets/js/diff.js、data/bundle.js。
   全程本地运行：不发请求（file:// 也能用），数据只写入本机 localStorage 草稿。 */
(function () {
  "use strict";

  var B = window.ASTERIA_BUNDLE;
  var R = window.AsteriaRules;
  var D = window.AsteriaDiff;
  var CONFIG = window.ASTERIA_CONFIG || {};

  var panel = document.getElementById("panel");
  var checkList = document.getElementById("check-list");
  var chips = document.getElementById("check-chips");
  var outBody = document.getElementById("out-body");
  var authorInput = document.getElementById("author");
  var repoNote = document.getElementById("repo-note");
  var draftNote = document.getElementById("draft-note");
  var resetButton = document.getElementById("reset-draft");

  if (!B || !R || !D) {
    panel.textContent = "共创台的数据包没有加载成功：请确认 data/bundle.js 存在，或运行 node scripts/build-bundle.mjs。";
    return;
  }

  var STORE_KEY = "asteria.workbench.draft.v1";
  var originalDocs = {};
  B.docs.forEach(function (doc) {
    originalDocs[doc.path] = doc.text;
  });
  var originalCommunityText = B.communityText;
  var originalCommunity = JSON.parse(originalCommunityText);

  var state = {
    community: clone(originalCommunity),
    docs: {},
    view: null,
    editing: null,
    restored: false
  };

  var docById = {};
  B.docs.forEach(function (doc) {
    docById[docId(doc.path)] = doc.path;
  });

  /* ---------- 小工具 ---------- */

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function h(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value == null || value === false) return;
        if (key === "class") node.className = value;
        else if (key === "text") node.textContent = value;
        else node.setAttribute(key, value);
      });
    }
    (children || []).forEach(function (child) {
      if (child == null || child === false) return;
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    });
    return node;
  }

  function docId(path) {
    return String(path).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function chapterData(id) {
    return (B.v19.chapters || []).filter(function (chapter) {
      return chapter.id === id;
    })[0];
  }

  function chapterIndex(id) {
    return (B.v19.chapters || []).findIndex(function (chapter) {
      return chapter.id === id;
    });
  }

  function docText(path) {
    return state.docs[path] != null ? state.docs[path] : originalDocs[path];
  }

  function getEntry(chapterId, create) {
    var chapters = state.community.chapters;
    if (!chapters) {
      if (!create) return { notes: [], errata: [] };
      chapters = state.community.chapters = {};
    }
    if (!chapters[chapterId]) {
      if (!create) return { notes: [], errata: [] };
      chapters[chapterId] = { notes: [], errata: [] };
    }
    var entry = chapters[chapterId];
    if (!Array.isArray(entry.notes)) entry.notes = [];
    if (!Array.isArray(entry.errata)) entry.errata = [];
    return entry;
  }

  function author() {
    return (authorInput.value || "").trim();
  }

  function ctx() {
    return {
      chapters: (B.v19.chapters || []).map(function (chapter) {
        return { id: chapter.id, title: chapter.title, number: chapter.number };
      }),
      v19: B.v19,
      reportNumbers: B.reportNumbers,
      files: B.files,
      allowedHosts: CONFIG.repo ? [String(CONFIG.repo.owner).toLowerCase() + ".github.io"] : []
    };
  }

  /* ---------- 本地草稿 ---------- */

  var saveTimer = null;
  function saveDraftNow() {
    try {
      localStorage.setItem(
        STORE_KEY,
        JSON.stringify({ community: state.community, docs: state.docs, author: authorInput.value })
      );
    } catch (error) {
      /* 隐私模式下写入失败时忽略：编辑仍然可用，只是不保留草稿。 */
    }
  }

  function saveDraft() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveDraftNow, 400);
  }

  window.addEventListener("pagehide", saveDraftNow);
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") saveDraftNow();
  });

  function restoreDraft() {
    var raw;
    try {
      raw = localStorage.getItem(STORE_KEY);
    } catch (error) {
      return;
    }
    if (!raw) return;
    try {
      var saved = JSON.parse(raw);
      if (saved && saved.community) state.community = saved.community;
      if (saved && saved.docs) {
        Object.keys(saved.docs).forEach(function (path) {
          if (originalDocs[path] != null && saved.docs[path] !== originalDocs[path]) {
            state.docs[path] = saved.docs[path];
          }
        });
      }
      if (saved && typeof saved.author === "string" && saved.author) authorInput.value = saved.author;
      state.restored = Object.keys(state.docs).length > 0 ||
        JSON.stringify(state.community) !== JSON.stringify(originalCommunity);
    } catch (error) {
      state.restored = false;
    }
  }

  resetButton.addEventListener("click", function () {
    try {
      localStorage.removeItem(STORE_KEY);
    } catch (error) {
      /* 忽略 */
    }
    state.community = clone(originalCommunity);
    state.docs = {};
    state.editing = null;
    state.restored = false;
    draftNote.hidden = true;
    route(true);
  });

  authorInput.addEventListener("input", saveDraft);

  /* ---------- 校验 ---------- */

  var baselineKeys = null;
  function issueKey(issue) {
    return issue.code + "|" + JSON.stringify(issue.at || null) + "|" + issue.message;
  }

  function buildBaseline() {
    var context = ctx();
    var keys = Object.create(null);
    R.validateDraft({ community: originalCommunity, docs: [] }, context).issues.forEach(function (issue) {
      keys[issueKey(issue)] = true;
    });
    B.docs.forEach(function (doc) {
      splitSections(doc.text).forEach(function (section) {
        R.validateDocSection({ path: doc.path, heading: section.heading, body: section.body }, context).forEach(
          function (issue) {
            keys[issueKey(issue)] = true;
          }
        );
      });
    });
    return keys;
  }

  function changedSections() {
    var out = [];
    Object.keys(state.docs).forEach(function (path) {
      var text = state.docs[path];
      if (text === originalDocs[path]) return;
      var before = sectionMap(originalDocs[path]);
      splitSections(text).forEach(function (section) {
        var old = before[section.heading];
        if (old == null || old !== section.body) {
          out.push({ path: path, heading: section.heading, body: section.body });
        }
      });
    });
    return out;
  }

  function sectionMap(text) {
    var map = {};
    splitSections(text).forEach(function (section) {
      map[section.heading] = section.body;
    });
    return map;
  }

  var validateTimer = null;
  function scheduleValidate() {
    clearTimeout(validateTimer);
    validateTimer = setTimeout(function () {
      runValidate();
      rebuildOutput();
      markDirty();
    }, 160);
  }

  function runValidate() {
    if (!baselineKeys) baselineKeys = buildBaseline();
    var result = R.validateDraft(
      { community: state.community, docs: changedSections() },
      ctx()
    );
    var fresh = result.issues.filter(function (issue) {
      return !baselineKeys[issueKey(issue)];
    });
    renderIssues(fresh, result);
  }

  function renderIssues(issues, result) {
    chips.textContent = "";
    var errors = issues.filter(function (issue) {
      return issue.level === "error";
    }).length;
    var warnings = issues.length - errors;
    chips.appendChild(h("span", { class: "chip " + (errors ? "error" : "ok") }, [errors + " 错误"]));
    chips.appendChild(h("span", { class: "chip " + (warnings ? "warn" : "") }, [warnings + " 提示"]));
    chips.setAttribute("aria-label", "当前校验结果：" + errors + " 个错误，" + warnings + " 个提示");

    checkList.textContent = "";
    if (!issues.length) {
      checkList.appendChild(
        h("li", { class: "issue-empty" }, [
          result.ok ? "没有发现阻塞提交的问题。" : "问题已按原文基线过滤，当前改动没有新增提示。"
        ])
      );
      return;
    }
    issues.forEach(function (issue) {
      var item = h("li", { class: "issue " + issue.level });
      item.appendChild(h("span", { class: "lvl" }, [issue.level === "error" ? "错误" : "提示"]));
      var body = h("p");
      var button = h("button", { class: "jump", type: "button" }, [issue.message]);
      button.addEventListener("click", function () {
        jumpTo(issue.at);
      });
      body.appendChild(button);
      var where = whereLabel(issue.at);
      if (where) body.appendChild(h("span", { class: "where" }, [where]));
      item.appendChild(body);
      checkList.appendChild(item);
    });
  }

  function whereLabel(at) {
    if (!at) return "";
    if (at.scope === "doc") return at.path + (at.heading ? " · " + at.heading : "");
    if (at.kind === "glossary") return "术语表 · 第 " + (at.index + 1) + " 条";
    var chapter = chapterData(at.chapter);
    var name = chapter ? chapter.number + " " + chapter.title : at.chapter;
    if (at.kind === "note") return name + " · 说明 " + (at.index + 1);
    if (at.kind === "errata") return name + " · 勘误 " + (at.index + 1);
    return name;
  }

  function jumpTo(at) {
    if (!at) return;
    var target = null;
    if (at.kind === "note" || at.kind === "errata") {
      target = panel.querySelector('[data-kind="' + at.kind + '"][data-index="' + at.index + '"]');
    } else if (at.kind === "glossary" && state.view && state.view.type === "glossary") {
      target = panel.querySelector('[data-kind="glossary"][data-index="' + at.index + '"]');
    } else if (at.scope === "doc" && state.view && state.view.type === "doc") {
      if (at.heading && state.editing && at.heading !== state.editing.heading) {
        var select = panel.querySelector("#doc-section");
        if (select) {
          select.value = at.heading;
          select.dispatchEvent(new Event("change"));
        }
      }
      target = panel.querySelector("[data-editor]");
    }
    if (!target) return;
    var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    var field = target.querySelector("input, textarea, select");
    if (field) field.focus({ preventScroll: true });
  }

  /* ---------- 路由与侧栏 ---------- */

  function markSidebar(key) {
    Array.prototype.forEach.call(document.querySelectorAll(".side-list a"), function (link) {
      if (link.id === key) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  function sidebarKey(view) {
    if (view.type === "glossary") return "glossary";
    if (view.type === "doc") return docId(view.path);
    return view.id;
  }

  function markDirty() {
    Array.prototype.forEach.call(document.querySelectorAll(".side-list a"), function (link) {
      var target = link.getAttribute("data-target") || "";
      var kind = target.split(":")[0];
      var value = target.slice(kind.length + 1);
      var dirty = false;
      if (kind === "chapter") {
        var entry = getEntry(value, false);
        var before = (originalCommunity.chapters && originalCommunity.chapters[value]) || { notes: [], errata: [] };
        dirty = JSON.stringify(entry) !== JSON.stringify(before);
      } else if (kind === "doc") {
        dirty = state.docs[value] != null && state.docs[value] !== originalDocs[value];
      } else if (kind === "glossary") {
        dirty = JSON.stringify(state.community.glossary || []) !== JSON.stringify(originalCommunity.glossary || []);
      }
      link.classList.toggle("dirty", dirty);
    });
  }

  function route(force) {
    var hash = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    var view = null;
    if (hash === "glossary") view = { type: "glossary" };
    else if (chapterData(hash)) view = { type: "chapter", id: hash };
    else if (docById[hash]) view = { type: "doc", path: docById[hash] };
    if (!view) view = { type: "chapter", id: (B.v19.chapters || [])[0].id };

    var same = !force && state.view && JSON.stringify(state.view) === JSON.stringify(view);
    state.view = view;
    markSidebar(sidebarKey(view));
    if (same) {
      markDirty();
      return;
    }
    state.editing = null;
    if (view.type === "chapter") renderChapter(view.id);
    else if (view.type === "doc") renderDoc(view.path);
    else renderGlossary();
    runValidate();
    rebuildOutput();
    markDirty();
  }

  /* ---------- 章节视图 ---------- */

  function renderChapter(id) {
    var chapter = chapterData(id);
    var index = chapterIndex(id);
    panel.textContent = "";
    panel.appendChild(chapterHead(chapter, index));
    panel.appendChild(recordBlock(chapter, index));
    panel.appendChild(notesBlock(chapter));
    panel.appendChild(errataBlock(chapter, index));
  }

  function chapterHead(chapter, index) {
    var head = h("header", { class: "panel-head" });
    head.appendChild(h("p", { class: "eyebrow" }, ["CHAPTER " + chapter.number + " / " + chapter.id.toUpperCase()]));
    head.appendChild(h("h2", { id: "panel-title" }, [chapter.title]));
    head.appendChild(h("p", { class: "panel-lede" }, [chapter.intro]));
    var links = h("p", { class: "panel-links" });
    links.appendChild(h("a", { href: "report/v19.html#" + chapter.id }, ["读原文 →"]));
    links.appendChild(h("a", { href: "data/v19.json" }, ["data/v19.json"]));
    links.appendChild(h("a", { href: "docs/03-data-dictionary.md" }, ["数据字典 →"]));
    head.appendChild(links);
    return head;
  }

  function metricTable(metric) {
    var wrap = h("div", { class: "rec-scroll" });
    var table = h("table", { class: "rec-table" });
    table.appendChild(h("caption", null, [metric.title + " · " + metric.rows.length + " 行"]));
    var thead = h("thead");
    var headRow = h("tr");
    metric.columns.forEach(function (column) {
      headRow.appendChild(h("th", { scope: "col" }, [column.label]));
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    var tbody = h("tbody");
    metric.rows.forEach(function (row) {
      var tr = h("tr");
      metric.columns.forEach(function (column) {
        var value = row[column.key];
        tr.appendChild(h("td", null, [value == null ? "—" : String(value)]));
      });
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    return wrap;
  }

  function recordBlock(chapter) {
    var block = h("section", { class: "block" });
    block.appendChild(h("h3", null, ["记录层 · 只读"]));
    block.appendChild(
      h("p", { class: "hint" }, [
        "以下数值来自 data/v19.json，与 report/v19.html 逐项对应。共创台不修改记录层；需要更正时，在下方登记勘误提案。"
      ])
    );
    (chapter.metrics || []).forEach(function (metric) {
      block.appendChild(metricTable(metric));
    });
    var facts = chapterFacts(chapter);
    if (facts.length) {
      var dl = h("dl", { class: "rec-facts" });
      facts.forEach(function (fact) {
        dl.appendChild(h("dt", null, [fact.label]));
        dl.appendChild(h("dd", null, [fact.value]));
      });
      block.appendChild(dl);
    }
    var more = chapterMore(chapter);
    if (more) block.appendChild(more);
    return block;
  }

  function chapterFacts(chapter) {
    var facts = [];
    if (chapter.timeline) {
      var segments = chapter.timeline.rounds.reduce(function (total, round) {
        return total + round.segments.length;
      }, 0);
      facts.push({
        label: "时间轴",
        value: chapter.timeline.rounds.length + " 轮，每轮 " + chapter.timeline.totalSeconds + " 秒，共 " + segments + " 段"
      });
    }
    if (chapter.retest) {
      facts.push({
        label: "末次复测",
        value: chapter.retest.seconds + " 秒 · 中位 " + chapter.retest.medianMs + " ms · P95 " + chapter.retest.p95Ms + " ms"
      });
    }
    if (chapter.jupiterMaxGapMs != null) {
      facts.push({ label: "木星段峰值", value: chapter.jupiterMaxGapMs + " ms" });
    }
    if (chapter.tenStarSeconds != null) {
      facts.push({ label: "十星巡航", value: chapter.tenStarSeconds + " 秒" });
    }
    if (chapter.film) {
      var film = chapter.film;
      facts.push({
        label: "影片",
        value: film.frames + " 帧 · " + film.width + " × " + film.height + " · " + film.durationSeconds + " 秒 · " + film.codec
      });
      facts.push({
        label: "解码核对",
        value: film.decodedVideoFrames + " 帧 · " + film.decodedAudioPackets + " 音频包 · 定位 " + film.seekPoints + " 个时刻"
      });
    }
    if (chapter.photos) {
      var largest = chapter.photos.reduce(function (max, photo) {
        return photo.width * photo.height > max.width * max.height ? photo : max;
      }, chapter.photos[0]);
      facts.push({
        label: "原片",
        value: chapter.photos.length + " 张，最大 " + largest.width + " × " + largest.height + "（" + largest.caption + "）"
      });
    }
    if (chapter.items) {
      facts.push({ label: "条目", value: chapter.items.length + " 项" });
    }
    if (chapter.manualPresets) {
      facts.push({ label: "手动档", value: chapter.manualPresets.length + " 组" });
    }
    return facts;
  }

  function chapterMore(chapter) {
    var groups = [];
    if (chapter.methodology) {
      groups.push({
        title: "方法与口径",
        items: chapter.methodology.map(function (item) {
          return item.label + "：" + item.text;
        })
      });
    }
    if (chapter.notes) {
      groups.push({ title: "原文附注", items: chapter.notes });
    }
    if (chapter.beforeAfter) {
      groups.push({
        title: "修正前后",
        items: [
          "修正前峰值：" + chapter.beforeAfter.beforePeakGapMs.join(" / ") + " ms",
          "修正后：" +
            chapter.beforeAfter.after
              .map(function (item) {
                return item.route + " " + item.seconds + " 秒，峰值 " + item.peakGapMs + " ms";
              })
              .join("；")
        ]
      });
    }
    if (chapter.checkedBehaviors) {
      groups.push({ title: "另测行为", items: chapter.checkedBehaviors });
    }
    if (chapter.passedChecks) {
      groups.push({ title: "通过项", items: chapter.passedChecks });
    }
    if (chapter.items && chapter.items[0] && chapter.items[0].summary) {
      groups.push({
        title: "覆盖条目",
        items: chapter.items.map(function (item) {
          return item.title + "：" + item.summary;
        })
      });
    } else if (chapter.items) {
      groups.push({
        title: "边界条目",
        items: chapter.items.map(function (item) {
          return item.text;
        })
      });
    }
    if (chapter.photos) {
      groups.push({
        title: "原片清单",
        items: chapter.photos.map(function (photo) {
          return photo.caption + " · " + photo.timeSeconds + " s · " + photo.width + " × " + photo.height + " · " + photo.file;
        })
      });
    }
    if (!groups.length) return null;

    var details = h("details", { class: "rec-more" });
    details.appendChild(
      h("summary", null, [
        "原文摘录（" +
          groups
            .map(function (group) {
              return group.title;
            })
            .join(" · ") +
          "）"
      ])
    );
    groups.forEach(function (group) {
      details.appendChild(h("p", { class: "hint" }, [group.title]));
      var list = h("ul");
      group.items.forEach(function (text) {
        list.appendChild(h("li", null, [text]));
      });
      details.appendChild(list);
      if (chapter.items && group.title === "覆盖条目") {
        details.appendChild(
          h("p", { class: "hint" }, ["证据文件位于源码包 " + chapter.evidencePath + " 目录，后缀为 ." + chapter.evidenceFormat + "。"])
        );
      }
    });
    return details;
  }

  /* ---------- 社区层：说明 ---------- */

  function field(labelText, input, className) {
    var wrap = h("label", { class: "field " + (className || "") });
    wrap.appendChild(h("span", null, [labelText]));
    wrap.appendChild(input);
    return wrap;
  }

  function notesBlock(chapter) {
    var entry = getEntry(chapter.id, false);
    var block = h("section", { class: "block", id: "notes-" + chapter.id });
    var title = h("h3", null, ["社区层 · 补充说明"]);
    title.appendChild(h("span", { class: "count" }, [String((entry.notes || []).length)]));
    block.appendChild(title);
    block.appendChild(
      h("p", { class: "hint" }, [
        "写口径、背景或疑问。每条一个 id，方便在 Issue 与 PR 里互相引用；纯文本即可，不要写 HTML。"
      ])
    );
    var list = h("div", { class: "stack" });
    list.setAttribute("data-list", "notes");
    (entry.notes || []).forEach(function (note, index) {
      list.appendChild(noteCard(chapter, note, index));
    });
    block.appendChild(list);

    var add = h("button", { class: "btn small", type: "button" }, ["+ 新增说明"]);
    add.addEventListener("click", function () {
      addNote(chapter.id);
    });
    block.appendChild(h("div", { class: "block-actions" }, [add]));
    return block;
  }

  function noteCard(chapter, note, index) {
    var card = h("fieldset", { class: "card-edit" });
    card.setAttribute("data-kind", "note");
    card.setAttribute("data-index", String(index));
    card.appendChild(h("legend", null, ["说明 " + (index + 1)]));

    var row = h("div", { class: "field-row" });
    row.appendChild(
      field("标识", bindField("text", note.id, function (value) {
        setItem(chapter.id, "notes", index, "id", value);
      }))
    );
    var kindSelect = h("select");
    [["note", "补充说明"], ["context", "背景口径"], ["question", "待解疑问"]].forEach(function (pair) {
      var option = h("option", { value: pair[0] }, [pair[1]]);
      if (note.kind === pair[0]) option.setAttribute("selected", "selected");
      kindSelect.appendChild(option);
    });
    kindSelect.addEventListener("change", function () {
      setItem(chapter.id, "notes", index, "kind", kindSelect.value);
    });
    row.appendChild(field("类型", kindSelect));
    card.appendChild(row);

    var area = h("textarea", { rows: "4", spellcheck: "false" });
    area.value = note.text || "";
    area.addEventListener("input", function () {
      setItem(chapter.id, "notes", index, "text", area.value);
    });
    card.appendChild(field("正文", area));

    card.appendChild(
      field("署名", bindField("text", note.author, function (value) {
        setItem(chapter.id, "notes", index, "author", value);
      }))
    );

    var remove = h("button", { class: "link", type: "button" }, ["删除这条"]);
    remove.addEventListener("click", function () {
      removeItem(chapter.id, "notes", index);
    });
    card.appendChild(h("div", { class: "card-actions" }, [remove]));
    return card;
  }

  function bindField(type, value, onChange) {
    var input = h("input", { type: "text", spellcheck: "false", autocomplete: "off" });
    input.value = value == null ? "" : String(value);
    input.addEventListener("input", function () {
      onChange(input.value);
    });
    return input;
  }

  function setItem(chapterId, kind, index, key, value) {
    var entry = getEntry(chapterId, true);
    var item = entry[kind][index];
    if (!item) return;
    item[key] = value;
    scheduleValidate();
    saveDraft();
  }

  function removeItem(chapterId, kind, index) {
    var entry = getEntry(chapterId, true);
    entry[kind].splice(index, 1);
    scheduleValidate();
    saveDraft();
    if (kind === "notes") refreshNotes(chapterData(chapterId));
    else refreshErrata(chapterData(chapterId));
  }

  function addNote(chapterId) {
    var entry = getEntry(chapterId, true);
    entry.notes.push({
      id: nextId(chapterId, "note"),
      kind: "note",
      text: "",
      author: author()
    });
    scheduleValidate();
    saveDraft();
    refreshNotes(chapterData(chapterId));
  }

  function refreshNotes(chapter) {
    var list = panel.querySelector('[data-list="notes"]');
    if (!list) return;
    var entry = getEntry(chapter.id, false);
    list.textContent = "";
    (entry.notes || []).forEach(function (note, index) {
      list.appendChild(noteCard(chapter, note, index));
    });
    var count = panel.querySelector("#notes-" + chapter.id + " .count");
    if (count) count.textContent = String((entry.notes || []).length);
  }

  function nextId(chapterId, prefix) {
    var entry = getEntry(chapterId, false);
    var ids = {};
    (entry.notes || []).forEach(function (note) {
      ids[note.id] = true;
    });
    (entry.errata || []).forEach(function (item) {
      ids[item.id] = true;
    });
    var n = 1;
    while (ids[prefix + "-" + String(n).padStart(2, "0")]) n += 1;
    return prefix + "-" + String(n).padStart(2, "0");
  }

  /* ---------- 社区层：勘误 ---------- */

  function numericFields(chapter, index) {
    var friendly = [];
    var seen = Object.create(null);
    (chapter.metrics || []).forEach(function (metric, mi) {
      metric.rows.forEach(function (row, ri) {
        metric.columns.forEach(function (column) {
          if (typeof row[column.key] !== "number") return;
          var path = "chapters[" + index + "].metrics[" + mi + "].rows[" + ri + "]." + column.key;
          seen[path] = true;
          friendly.push({
            path: path,
            label: metric.title + " · 第 " + row.round + " 轮 · " + column.label,
            value: row[column.key]
          });
        });
      });
    });

    var generic = [];
    walkNumbers(chapter, "chapters[" + index + "]", generic);
    generic.forEach(function (item) {
      if (seen[item.path]) return;
      if (item.path.indexOf(".metrics[") >= 0) return;
      friendly.push({ path: item.path, label: item.path.replace("chapters[" + index + "].", ""), value: item.value });
    });
    return friendly;
  }

  function walkNumbers(node, path, out) {
    if (typeof node === "number") {
      out.push({ path: path, value: node });
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(function (item, index) {
        walkNumbers(item, path + "[" + index + "]", out);
      });
      return;
    }
    if (node && typeof node === "object") {
      Object.keys(node).forEach(function (key) {
        walkNumbers(node[key], path + "." + key, out);
      });
    }
  }

  function errataBlock(chapter, index) {
    var entry = getEntry(chapter.id, false);
    var block = h("section", { class: "block", id: "errata-" + chapter.id });
    var title = h("h3", null, ["社区层 · 勘误提案"]);
    title.appendChild(h("span", { class: "count" }, [String((entry.errata || []).length)]));
    block.appendChild(title);
    block.appendChild(
      h("p", { class: "hint" }, [
        "记录层的数值不在这里改。选一个字段、写下建议值、依据与原文位置；维护者核对原始发行后，会在记录修订中处理。"
      ])
    );
    var list = h("div", { class: "stack" });
    list.setAttribute("data-list", "errata");
    (entry.errata || []).forEach(function (item, i) {
      list.appendChild(errataCard(chapter, item, i));
    });
    block.appendChild(list);

    var add = h("button", { class: "btn small", type: "button" }, ["+ 新增勘误提案"]);
    add.addEventListener("click", function () {
      addErrata(chapter, index);
    });
    block.appendChild(h("div", { class: "block-actions" }, [add]));
    return block;
  }

  function errataCard(chapter, item, index) {
    var chapterKey = chapter.id;
    var card = h("fieldset", { class: "card-edit" });
    card.setAttribute("data-kind", "errata");
    card.setAttribute("data-index", String(index));
    card.appendChild(h("legend", null, ["勘误 " + (index + 1)]));

    var fields = numericFields(chapter, chapterIndex(chapterKey));
    var select = h("select");
    var matched = false;
    fields.forEach(function (field) {
      var option = h("option", { value: field.path }, [field.label + " · " + field.value]);
      if (field.path === item.path) {
        option.setAttribute("selected", "selected");
        matched = true;
      }
      select.appendChild(option);
    });
    if (!matched && item.path) {
      var extra = h("option", { value: item.path }, [item.path]);
      extra.setAttribute("selected", "selected");
      select.appendChild(extra);
    }

    var fromInput = h("input", { type: "text", readonly: "readonly" });
    fromInput.value = String(item.from == null ? "" : item.from);

    select.addEventListener("change", function () {
      var found = fields.filter(function (field) {
        return field.path === select.value;
      })[0];
      var entry = getEntry(chapterKey, true);
      var target = entry.errata[index];
      if (!target) return;
      target.path = select.value;
      target.from = found ? found.value : "";
      fromInput.value = String(target.from);
      scheduleValidate();
      saveDraft();
    });

    var row = h("div", { class: "field-row" });
    row.appendChild(field("记录层字段", select));
    var fromField = field("原值（自动带出）", fromInput);
    row.appendChild(fromField);
    card.appendChild(row);

    var toInput = h("input", { type: "text", inputmode: "decimal", spellcheck: "false" });
    toInput.value = item.to == null ? "" : String(item.to);
    toInput.addEventListener("input", function () {
      var entry = getEntry(chapterKey, true);
      var target = entry.errata[index];
      if (!target) return;
      var raw = toInput.value.trim();
      var number = Number(raw);
      target.to = raw !== "" && Number.isFinite(number) ? number : raw;
      scheduleValidate();
      saveDraft();
    });
    card.appendChild(field("建议值", toInput));

    var reason = h("textarea", { rows: "3" });
    reason.value = item.reason || "";
    reason.addEventListener("input", function () {
      setItem(chapterKey, "errata", index, "reason", reason.value);
    });
    card.appendChild(field("依据说明", reason));

    var evidence = h("input", { type: "text", spellcheck: "false", placeholder: "report/v19.html#performance" });
    evidence.value = item.evidence || "";
    evidence.addEventListener("input", function () {
      setItem(chapterKey, "errata", index, "evidence", evidence.value);
    });
    card.appendChild(field("原文位置或证据", evidence));

    card.appendChild(
      field("标识", bindField("text", item.id, function (value) {
        setItem(chapterKey, "errata", index, "id", value);
      }))
    );

    card.appendChild(h("p", { class: "hint" }, ["状态固定为 proposed：勘误先登记，合并后由维护者在记录修订中处理。"]));

    var remove = h("button", { class: "link", type: "button" }, ["删除这条"]);
    remove.addEventListener("click", function () {
      removeItem(chapterKey, "errata", index);
    });
    card.appendChild(h("div", { class: "card-actions" }, [remove]));
    return card;
  }

  function addErrata(chapter, index) {
    var entry = getEntry(chapter.id, true);
    var fields = numericFields(chapter, index);
    var first = fields[0];
    entry.errata.push({
      id: nextId(chapter.id, "fix"),
      path: first ? first.path : "",
      from: first ? first.value : "",
      to: "",
      reason: "",
      evidence: "report/v19.html#" + chapter.id,
      status: "proposed"
    });
    scheduleValidate();
    saveDraft();
    refreshErrata(chapter);
  }

  function refreshErrata(chapter) {
    var list = panel.querySelector('[data-list="errata"]');
    if (!list) return;
    var entry = getEntry(chapter.id, false);
    list.textContent = "";
    (entry.errata || []).forEach(function (item, index) {
      list.appendChild(errataCard(chapter, item, index));
    });
    var count = panel.querySelector("#errata-" + chapter.id + " .count");
    if (count) count.textContent = String((entry.errata || []).length);
  }

  /* ---------- 术语表 ---------- */

  function renderGlossary() {
    panel.textContent = "";
    var head = h("header", { class: "panel-head" });
    head.appendChild(h("p", { class: "eyebrow" }, ["SHARED VOCABULARY"]));
    head.appendChild(h("h2", { id: "panel-title" }, ["术语表"]));
    head.appendChild(
      h("p", { class: "panel-lede" }, [
        "同一个词在不同章节里可能指不同口径。术语表把用法固定下来，让评审时先把词对齐，再谈数值。"
      ])
    );
    head.appendChild(
      h("p", { class: "panel-links" }, [h("a", { href: "docs/03-data-dictionary.md" }, ["数据字典 →"])])
    );
    panel.appendChild(head);

    var block = h("section", { class: "block" });
    var title = h("h3", null, ["社区层 · 术语"]);
    title.appendChild(h("span", { class: "count" }, [String((state.community.glossary || []).length)]));
    block.appendChild(title);
    block.appendChild(h("p", { class: "hint" }, ["术语 2–24 字，释义 8–240 字；不要和已有术语重复。"]));

    var list = h("div", { class: "stack" });
    list.setAttribute("data-list", "glossary");
    (state.community.glossary || []).forEach(function (entry, index) {
      list.appendChild(glossaryCard(entry, index));
    });
    block.appendChild(list);

    var add = h("button", { class: "btn small", type: "button" }, ["+ 新增术语"]);
    add.addEventListener("click", function () {
      if (!Array.isArray(state.community.glossary)) state.community.glossary = [];
      state.community.glossary.push({ term: "", definition: "", author: author() });
      scheduleValidate();
      saveDraft();
      refreshGlossary();
    });
    block.appendChild(h("div", { class: "block-actions" }, [add]));
    panel.appendChild(block);
  }

  function glossaryCard(entry, index) {
    var card = h("fieldset", { class: "card-edit" });
    card.setAttribute("data-kind", "glossary");
    card.setAttribute("data-index", String(index));
    card.appendChild(h("legend", null, ["术语 " + (index + 1)]));

    var row = h("div", { class: "field-row" });
    row.appendChild(
      field("术语", bindField("text", entry.term, function (value) {
        setGlossary(index, "term", value);
      }))
    );
    row.appendChild(
      field("署名", bindField("text", entry.author, function (value) {
        setGlossary(index, "author", value);
      }))
    );
    card.appendChild(row);

    var area = h("textarea", { rows: "3" });
    area.value = entry.definition || "";
    area.addEventListener("input", function () {
      setGlossary(index, "definition", area.value);
    });
    card.appendChild(field("释义", area));

    var remove = h("button", { class: "link", type: "button" }, ["删除这条"]);
    remove.addEventListener("click", function () {
      state.community.glossary.splice(index, 1);
      scheduleValidate();
      saveDraft();
      refreshGlossary();
    });
    card.appendChild(h("div", { class: "card-actions" }, [remove]));
    return card;
  }

  function setGlossary(index, key, value) {
    if (!Array.isArray(state.community.glossary)) state.community.glossary = [];
    if (!state.community.glossary[index]) return;
    state.community.glossary[index][key] = value;
    scheduleValidate();
    saveDraft();
  }

  function refreshGlossary() {
    var list = panel.querySelector('[data-list="glossary"]');
    if (!list) return;
    list.textContent = "";
    (state.community.glossary || []).forEach(function (entry, index) {
      list.appendChild(glossaryCard(entry, index));
    });
    var count = panel.querySelector(".block h3 .count");
    if (count) count.textContent = String((state.community.glossary || []).length);
  }

  /* ---------- 文档视图 ---------- */

  var splitSections = R.splitSections;

  function renderDoc(path) {
    var doc = B.docs.filter(function (item) {
      return item.path === path;
    })[0];
    var text = docText(path);
    var sections = splitSections(text);
    var preferred = (sections.filter(function (section) {
      return section.heading !== "文首说明";
    })[0] || sections[0]).heading;
    if (state.editing && state.editing.path === path) preferred = state.editing.heading;
    openSection(path, preferred);

    panel.textContent = "";
    var head = h("header", { class: "panel-head" });
    head.appendChild(h("p", { class: "eyebrow" }, ["DOCUMENT / " + path.toUpperCase()]));
    head.appendChild(h("h2", { id: "panel-title" }, [doc.title]));
    head.appendChild(
      h("p", { class: "panel-lede" }, [
        "按小节编辑正文。标题层级、代码块与其它小节保持不变；改完这一段，补丁里只会出现这几行差异。"
      ])
    );
    var links = h("p", { class: "panel-links" });
    links.appendChild(h("a", { href: path }, ["阅读当前版本 →"]));
    links.appendChild(h("a", { href: "docs/README.md" }, ["文档索引 →"]));
    head.appendChild(links);
    panel.appendChild(head);

    var block = h("section", { class: "block" });
    block.appendChild(h("h3", null, ["选择小节"]));
    block.appendChild(
      h("p", { class: "hint" }, ["共 " + sections.length + " 个小节。切换小节不会丢失已写的内容。"])
    );

    var picker = h("div", { class: "doc-picker" });
    var select = h("select", { id: "doc-section" });
    sections.forEach(function (section) {
      var option = h("option", { value: section.heading }, [section.heading]);
      if (section.heading === state.editing.heading) option.setAttribute("selected", "selected");
      select.appendChild(option);
    });
    picker.appendChild(field("小节", select));
    block.appendChild(picker);

    var area = h("textarea", { class: "doc-body", spellcheck: "false" });
    area.setAttribute("data-editor", "true");
    area.setAttribute("aria-label", "小节正文");
    area.value = displayBody(state.editing.body);
    area.addEventListener("input", function () {
      state.editing.body = area.value.replace(/\n+$/, "") + state.editing.trailer;
      state.docs[path] = state.editing.prefix + state.editing.body + state.editing.suffix;
      updateDocMeta();
      scheduleValidate();
      saveDraft();
    });

    var areaField = h("label", { class: "field" });
    areaField.appendChild(h("span", null, ["正文（Markdown）"]));
    areaField.appendChild(area);
    block.appendChild(areaField);

    var meta = h("p", { class: "doc-meta" });
    block.appendChild(meta);

    select.addEventListener("change", function () {
      openSection(path, select.value);
      area.value = displayBody(state.editing.body);
      updateDocMeta();
    });

    var restore = h("button", { class: "btn small ghost", type: "button" }, ["恢复本节原文"]);
    restore.addEventListener("click", function () {
      restoreSection(path);
      area.value = displayBody(state.editing.body);
      updateDocMeta();
      scheduleValidate();
      saveDraft();
    });
    block.appendChild(h("div", { class: "block-actions" }, [restore]));
    panel.appendChild(block);

    function updateDocMeta() {
      var body = state.editing.body;
      var lines = body.split("\n").length;
      var changed = displayBody(body) !== displayBody(originalSectionBody(path, state.editing.heading));
      meta.textContent = "";
      meta.appendChild(h("span", null, [lines + " 行"]));
      meta.appendChild(h("span", null, [Array.from(displayBody(body)).length + " 字"]));
      meta.appendChild(h("span", null, [changed ? "本节已改动" : "与原文一致"]));
    }
    updateDocMeta();
  }

  function displayBody(body) {
    return String(body == null ? "" : body).replace(/\n+$/, "");
  }

  function openSection(path, heading) {
    var text = docText(path);
    var sections = splitSections(text);
    var section = sections.filter(function (item) {
      return item.heading === heading;
    })[0] || sections[0];
    var body = section.body;
    var trailer = /\n*$/.exec(body)[0];
    state.editing = {
      path: path,
      heading: section.heading,
      prefix: text.slice(0, section.bodyStart),
      suffix: text.slice(section.bodyEnd),
      body: body,
      trailer: trailer
    };
  }

  function originalSectionBody(path, heading) {
    var sections = splitSections(originalDocs[path]);
    var section = sections.filter(function (item) {
      return item.heading === heading;
    })[0];
    return section ? section.body : "";
  }

  function restoreSection(path) {
    var heading = state.editing.heading;
    var body = originalSectionBody(path, heading);
    state.editing.body = body;
    state.editing.trailer = /\n*$/.exec(body)[0];
    state.docs[path] = state.editing.prefix + body + state.editing.suffix;
    if (state.docs[path] === originalDocs[path]) delete state.docs[path];
  }

  /* ---------- 补丁与产物 ---------- */

  function buildChanges() {
    var changes = [];
    var communityNow = JSON.stringify(state.community, null, 2) + "\n";
    if (communityNow !== originalCommunityText) {
      changes.push({
        path: "data/community.json",
        diff: D.unified("data/community.json", originalCommunityText, communityNow)
      });
    }
    Object.keys(state.docs)
      .sort()
      .forEach(function (path) {
        if (state.docs[path] === originalDocs[path]) return;
        changes.push({ path: path, diff: D.unified(path, originalDocs[path], state.docs[path]) });
      });
    return changes.filter(function (change) {
      return change.diff;
    });
  }

  function communitySummary() {
    var before = originalCommunity.chapters || {};
    var after = state.community.chapters || {};
    var lines = [];
    (B.v19.chapters || []).forEach(function (chapter) {
      var old = before[chapter.id] || { notes: [], errata: [] };
      var now = after[chapter.id] || { notes: [], errata: [] };
      var oldNotes = (old.notes || []).length;
      var newNotes = (now.notes || []).length;
      var oldErrata = (old.errata || []).length;
      var newErrata = (now.errata || []).length;
      if (newNotes !== oldNotes) {
        lines.push(chapter.title + "：补充说明 " + signed(newNotes - oldNotes) + " 条");
      }
      if (newErrata !== oldErrata) {
        lines.push(chapter.title + "：勘误提案 " + signed(newErrata - oldErrata) + " 条");
      }
      if (newNotes === oldNotes && newErrata === oldErrata && JSON.stringify(now) !== JSON.stringify(old)) {
        lines.push(chapter.title + "：修改了已有条目");
      }
    });
    var oldGlossary = (originalCommunity.glossary || []).length;
    var newGlossary = (state.community.glossary || []).length;
    if (newGlossary !== oldGlossary) {
      lines.push("术语表：术语 " + signed(newGlossary - oldGlossary) + " 条");
    } else if (JSON.stringify(state.community.glossary || []) !== JSON.stringify(originalCommunity.glossary || [])) {
      lines.push("术语表：修改了已有术语");
    }
    return lines;
  }

  function signed(number) {
    return (number > 0 ? "+" : "") + number;
  }

  function docSummary() {
    var lines = [];
    changedSections().forEach(function (section) {
      lines.push(section.path + " · 小节「" + section.heading + "」");
    });
    return lines;
  }

  function prTitle(changes) {
    var community = communitySummary();
    var docs = docSummary();
    if (community.length) return "共创台：" + community[0];
    if (docs.length) return "共创台：更新 " + docs[0];
    return "共创台：共创层修订";
  }

  function buildPr(changes, result, patchName) {
    var summary = communitySummary().concat(docSummary());
    var errors = result.errors;
    var warnings = result.warnings;
    var lines = [];
    lines.push("建议标题：" + prTitle(changes));
    lines.push("");
    lines.push("## 改了什么");
    if (summary.length) {
      summary.forEach(function (line) {
        lines.push("- " + line);
      });
    } else {
      lines.push("- （未填写）");
    }
    lines.push("");
    lines.push("## 校验");
    lines.push("- 浏览器内实时校验：" + errors + " 错误 / " + warnings + " 提示（规则来自 assets/js/rules.js）");
    lines.push("- 请在提交前复跑：`node scripts/validate.mjs`");
    lines.push("");
    lines.push("## 记录层声明");
    lines.push("- [x] 未改动 report/v19.html 的原文数据与结论");
    lines.push("- [x] 未改动 data/v19.json 的既有字段；勘误只登记为提案");
    lines.push("");
    lines.push("## 补丁");
    lines.push("- 文件：`" + patchName + "`");
    lines.push("- 应用：`git apply " + patchName + "`");
    lines.push("");
    lines.push("## 清单");
    lines.push("- [ ] 已阅读 CONTRIBUTING.md 的分层说明");
    lines.push("- [ ] 涉及数值时，已在说明里给出原文位置");
    lines.push("- [ ] 已附上 `node scripts/validate.mjs` 的输出");
    return lines.join("\n");
  }

  function renderDiff(text) {
    var pre = h("pre", { class: "diff" });
    text.split("\n").forEach(function (line, index, array) {
      if (index === array.length - 1 && line === "") return;
      var className = "";
      if (line.indexOf("@@") === 0) className = "hunk";
      else if (line.indexOf("--- ") === 0 || line.indexOf("+++ ") === 0) className = "meta";
      else if (line.indexOf("+") === 0) className = "add";
      else if (line.indexOf("-") === 0) className = "del";
      var span = h("span", { class: className });
      span.textContent = line + "\n";
      pre.appendChild(span);
    });
    return pre;
  }

  function patchName() {
    var now = new Date();
    var stamp =
      now.getFullYear() +
      String(now.getMonth() + 1).padStart(2, "0") +
      String(now.getDate()).padStart(2, "0");
    return "asteria-cocreation-" + stamp + ".patch";
  }

  function rebuildOutput() {
    var changes = buildChanges();
    if (!changes.length) {
      outBody.textContent = "";
      outBody.appendChild(
        h("p", { class: "hint" }, ["还没有改动。编辑任意字段后，这里会生成补丁与 PR 描述。"])
      );
      return;
    }

    var patch = changes
      .map(function (change) {
        return change.diff;
      })
      .join("");
    var result = R.validateDraft({ community: state.community, docs: changedSections() }, ctx());
    var blocked = result.errors > 0;

    outBody.textContent = "";
    var list = h("ul", { class: "out-files" });
    changes.forEach(function (change) {
      var stats = D.stats(change.diff);
      var delta = h("span", { class: "delta" });
      delta.appendChild(h("b", null, ["+" + stats.added]));
      delta.appendChild(document.createTextNode(" "));
      delta.appendChild(h("i", null, ["−" + stats.removed]));
      list.appendChild(h("li", null, [h("span", null, [change.path]), delta]));
    });
    outBody.appendChild(list);
    outBody.appendChild(
      h("p", { class: "out-note" }, [
        blocked
          ? "还有未解决的错误：先按右侧提示改完，再导出补丁。"
          : "校验通过，可以导出并提交。"
      ])
    );

    var name = patchName();
    var pr = buildPr(changes, result, name);

    var actions = h("div", { class: "out-actions" });
    var downloadPatch = h("button", { class: "btn small", type: "button" }, ["下载 .patch"]);
    downloadPatch.addEventListener("click", function () {
      download(name, patch, "text/plain;charset=utf-8");
    });
    var copyPatch = h("button", { class: "btn small ghost", type: "button" }, ["复制补丁"]);
    copyPatch.addEventListener("click", function () {
      copy(patch, copyPatch);
    });
    var copyPr = h("button", { class: "btn small ghost", type: "button" }, ["复制 PR 描述"]);
    copyPr.addEventListener("click", function () {
      copy(pr, copyPr);
    });
    var downloadPr = h("button", { class: "btn small ghost", type: "button" }, ["下载 PR 描述"]);
    downloadPr.addEventListener("click", function () {
      download(name.replace(/\.patch$/, "-pr.md"), pr, "text/markdown;charset=utf-8");
    });
    [downloadPatch, copyPatch, copyPr, downloadPr].forEach(function (button) {
      actions.appendChild(button);
    });
    outBody.appendChild(actions);

    var patchDetails = h("details", { class: "out-more" });
    patchDetails.appendChild(h("summary", null, ["补丁预览（unified diff）"]));
    patchDetails.appendChild(renderDiff(patch));
    outBody.appendChild(patchDetails);

    var prDetails = h("details", { class: "out-more" });
    prDetails.appendChild(h("summary", null, ["PR 描述"]));
    var prPre = h("pre", { class: "pr" });
    prPre.textContent = pr;
    prDetails.appendChild(prPre);
    outBody.appendChild(prDetails);

    var issueLink = h("a", { class: "out-note", href: issueHref() }, ["按模板新建 Issue →"]);
    outBody.appendChild(issueLink);
  }

  function issueHref() {
    if (CONFIG.issueUrl) return CONFIG.issueUrl(CONFIG.issues.templates.data);
    if (CONFIG.repoUrl) return CONFIG.repoUrl("issues/new");
    return "https://github.com/JBGZ001/asteria/issues/new";
  }

  function download(name, text, type) {
    var blob = new Blob([text], { type: type || "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = h("a", { href: url, download: name });
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 2000);
  }

  function copy(text, button) {
    var label = button.textContent;
    var done = function () {
      button.textContent = "已复制";
      setTimeout(function () {
        button.textContent = label;
      }, 1400);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {
        fallbackCopy(text, done);
      });
      return;
    }
    fallbackCopy(text, done);
  }

  function fallbackCopy(text, done) {
    var area = h("textarea");
    area.value = text;
    area.setAttribute("readonly", "readonly");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
      done();
    } catch (error) {
      window.prompt("手动复制下面的内容：", text);
    }
    area.remove();
  }

  /* ---------- 初始化 ---------- */

  function init() {
    if (CONFIG.isPlaceholder && CONFIG.isPlaceholder()) {
      repoNote.hidden = false;
      repoNote.appendChild(
        document.createTextNode(
          "仓库地址仍是占位值（"
        )
      );
      repoNote.appendChild(
        h("code", null, [CONFIG.repo.owner + "/" + CONFIG.repo.name])
      );
      repoNote.appendChild(
        document.createTextNode(
          "）。建仓后修改 assets/js/config.js 里的 repo.owner 与 repo.name，首页、共创台与 PR 描述里的链接会一起生效；在此之前，Issue 与 PR 链接只用于预览。"
        )
      );
    }

    restoreDraft();
    if (state.restored) {
      draftNote.hidden = false;
      draftNote.textContent = "已恢复上次未提交的本地草稿（只存在这台机器的浏览器里）。";
    }

    window.addEventListener("hashchange", function () {
      route(false);
    });
    route(true);
  }

  init();
}());
