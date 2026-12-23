/* 轻量 unified diff：生成、预览与自检回放。
   浏览器（共创台）与 Node（校验脚本）共用，不依赖第三方包。
   API：AsteriaDiff.splitLines / diffLines / unified / stats / apply */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module && module.exports) module.exports = api;
  if (root) root.AsteriaDiff = api;
}(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function splitLines(text) {
    var value = String(text == null ? "" : text).replace(/\r\n/g, "\n");
    var trailing = value.length > 0 && value.charAt(value.length - 1) === "\n";
    var body = trailing ? value.slice(0, -1) : value;
    if (body === "") return { lines: trailing ? [""] : [], trailing: trailing };
    return { lines: body.split("\n"), trailing: trailing };
  }

  /** 最长公共子序列，返回 eq / del / ins 操作序列。 */
  function diffLines(a, b) {
    var n = a.length;
    var m = b.length;
    var width = m + 1;
    var table = new Int32Array((n + 1) * width);
    for (var i = n - 1; i >= 0; i -= 1) {
      for (var j = m - 1; j >= 0; j -= 1) {
        table[i * width + j] =
          a[i] === b[j]
            ? table[(i + 1) * width + j + 1] + 1
            : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
      }
    }
    var ops = [];
    var x = 0;
    var y = 0;
    while (x < n && y < m) {
      if (a[x] === b[y]) {
        ops.push({ type: "eq", text: a[x] });
        x += 1;
        y += 1;
      } else if (table[(x + 1) * width + y] >= table[x * width + y + 1]) {
        ops.push({ type: "del", text: a[x] });
        x += 1;
      } else {
        ops.push({ type: "ins", text: b[y] });
        y += 1;
      }
    }
    while (x < n) {
      ops.push({ type: "del", text: a[x] });
      x += 1;
    }
    while (y < m) {
      ops.push({ type: "ins", text: b[y] });
      y += 1;
    }
    return ops;
  }

  function numberOps(ops) {
    var aNo = 0;
    var bNo = 0;
    ops.forEach(function (op) {
      if (op.type !== "ins") {
        aNo += 1;
        op.aNo = aNo;
      }
      if (op.type !== "del") {
        bNo += 1;
        op.bNo = bNo;
      }
    });
    return ops;
  }

  /** 把操作序列切成带上下文的 hunk。 */
  function buildHunks(ops, context) {
    var changed = [];
    ops.forEach(function (op, index) {
      if (op.type !== "eq") changed.push(index);
    });
    if (!changed.length) return [];

    var clusters = [];
    var start = changed[0];
    var last = changed[0];
    for (var i = 1; i < changed.length; i += 1) {
      if (changed[i] - last - 1 <= context * 2) {
        last = changed[i];
      } else {
        clusters.push([start, last]);
        start = changed[i];
        last = changed[i];
      }
    }
    clusters.push([start, last]);

    return clusters.map(function (cluster) {
      var from = cluster[0];
      var to = cluster[1];
      var before = 0;
      while (from > 0 && before < context && ops[from - 1].type === "eq") {
        from -= 1;
        before += 1;
      }
      var after = 0;
      while (to < ops.length - 1 && after < context && ops[to + 1].type === "eq") {
        to += 1;
        after += 1;
      }
      var slice = ops.slice(from, to + 1);
      var aCount = 0;
      var bCount = 0;
      var aStart = 0;
      var bStart = 0;
      var lines = [];
      slice.forEach(function (op) {
        if (op.type !== "ins") {
          aCount += 1;
          if (!aStart) aStart = op.aNo;
        }
        if (op.type !== "del") {
          bCount += 1;
          if (!bStart) bStart = op.bNo;
        }
        lines.push((op.type === "eq" ? " " : op.type === "del" ? "-" : "+") + op.text);
      });
      if (!aStart) aStart = 0;
      if (!bStart) bStart = 0;
      return {
        aStart: aStart,
        aCount: aCount,
        bStart: bStart,
        bCount: bCount,
        lines: lines
      };
    });
  }

  function unified(path, before, after, options) {
    options = options || {};
    var context = options.context == null ? 3 : options.context;
    var oldText = splitLines(before);
    var newText = splitLines(after);
    var ops = numberOps(diffLines(oldText.lines, newText.lines));
    var hunks = buildHunks(ops, context);
    if (!hunks.length) return "";
    var out = ["--- a/" + path, "+++ b/" + path];
    hunks.forEach(function (hunk) {
      out.push(
        "@@ -" + hunk.aStart + "," + hunk.aCount + " +" + hunk.bStart + "," + hunk.bCount + " @@"
      );
      hunk.lines.forEach(function (line) {
        out.push(line);
      });
    });
    return out.join("\n") + "\n";
  }

  function stats(patch) {
    var added = 0;
    var removed = 0;
    var files = [];
    String(patch || "")
      .split("\n")
      .forEach(function (line) {
        if (line.indexOf("+++ b/") === 0) files.push(line.slice(6));
        else if (line.charAt(0) === "+" && line.indexOf("+++ ") !== 0) added += 1;
        else if (line.charAt(0) === "-" && line.indexOf("--- ") !== 0) removed += 1;
      });
    return { files: files, added: added, removed: removed };
  }

  /** 回放补丁：仅用于自检，确认生成的补丁能还原编辑后的文件。 */
  function apply(patch, files) {
    var lines = String(patch || "").split("\n");
    var result = {};
    var i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (line.indexOf("--- a/") !== 0) {
        i += 1;
        continue;
      }
      var source = line.slice(6);
      i += 1;
      if (i >= lines.length || lines[i].indexOf("+++ b/") !== 0) {
        throw new Error("补丁格式错误：缺少 +++ 头（" + source + "）");
      }
      var target = lines[i].slice(6);
      i += 1;
      var original = splitLines(files[source] == null ? "" : files[source]);
      var output = [];
      var cursor = 0;
      while (i < lines.length && lines[i].indexOf("@@") === 0) {
        var header = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(lines[i]);
        if (!header) throw new Error("补丁格式错误：无法解析 hunk 头");
        var aStart = Number(header[1]);
        i += 1;
        while (cursor < aStart - 1) {
          output.push(original.lines[cursor]);
          cursor += 1;
        }
        while (i < lines.length && lines[i].charAt(0) !== "@" && lines[i].indexOf("--- a/") !== 0) {
          var body = lines[i];
          var prefix = body.charAt(0);
          var text = body.slice(1);
          if (prefix === " ") {
            output.push(text);
            cursor += 1;
          } else if (prefix === "-") {
            if (original.lines[cursor] !== text) {
              throw new Error("补丁回放失败：" + source + " 第 " + (cursor + 1) + " 行");
            }
            cursor += 1;
          } else if (prefix === "+") {
            output.push(text);
          }
          i += 1;
        }
      }
      while (cursor < original.lines.length) {
        output.push(original.lines[cursor]);
        cursor += 1;
      }
      result[target] = output.join("\n") + (original.trailing ? "\n" : "");
    }
    return result;
  }

  return {
    splitLines: splitLines,
    diffLines: diffLines,
    unified: unified,
    stats: stats,
    apply: apply
  };
}));
