/* 站点配置：仓库地址、共创入口、Issue 模板名集中在这里。
   本仓库指向 JBGZ001/asteria；fork 或迁移时只改 repo.owner 与 repo.name，
   首页、共创台与 PR 描述里的链接会一起生效。
   本文件不发请求：所有链接都是普通 <a>，点击后才由浏览器打开。 */
(function (root) {
  "use strict";

  var config = {
    version: "1.0.0",
    repo: {
      // 改这两行即可迁移仓库；isPlaceholder() 会在留空或写回占位值时给出提示
      owner: "JBGZ001",
      name: "asteria",
      branch: "main"
    },
    links: {
      home: "index.html",
      report: "report/v19.html",
      workbench: "workbench.html",
      data: "data/v19.json",
      community: "data/community.json",
      contributing: "CONTRIBUTING.md",
      manifesto: "docs/00-manifesto.md",
      dataDictionary: "docs/03-data-dictionary.md"
    },
    issues: {
      chooser: "issues/new/choose",
      templates: {
        data: "data_correction.yml",
        bug: "bug_report.yml",
        proposal: "proposal.yml"
      }
    }
  };

  /** 仓库地址仍是占位值时返回 true，界面据此提示「链接为占位」（迁移仓库时忘了改也能发现）。 */
  function isPlaceholder() {
    return config.repo.owner === "OWNER" || config.repo.name === "REPO";
  }

  /** 拼接 GitHub 站点地址，例如 repoUrl("issues/new")。 */
  function repoUrl(sub) {
    var base = "https://github.com/" + config.repo.owner + "/" + config.repo.name;
    return sub ? base + "/" + String(sub).replace(/^\/+/, "") : base;
  }

  /** 新建 Issue 的直达地址：可指定模板与标题、正文预填。 */
  function issueUrl(template, params) {
    params = params || {};
    var parts = [];
    if (params.title) parts.push("title=" + encodeURIComponent(params.title));
    if (params.body) parts.push("body=" + encodeURIComponent(params.body));
    if (template) {
      parts.push("template=" + encodeURIComponent(template));
      parts.push("labels=" + encodeURIComponent(params.labels || "co-creation"));
    }
    var path = "issues/new";
    if (parts.length) path += "?" + parts.join("&");
    else if (template === null) path = config.issues.chooser;
    return repoUrl(path);
  }

  config.isPlaceholder = isPlaceholder;
  config.repoUrl = repoUrl;
  config.issueUrl = issueUrl;

  root.ASTERIA_CONFIG = config;
}(typeof globalThis !== "undefined" ? globalThis : this));
