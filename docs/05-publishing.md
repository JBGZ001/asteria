# GitHub Pages 发布与托管

站点是纯静态的：没有构建步骤、没有服务端、没有外部依赖。把仓库推到 GitHub，开启 Pages 即可。

## 前提

- 仓库为公开仓库（Pages 对私有仓库的可用性取决于账户类型）。
- 默认分支为 `main`。
- 仓库根目录就是站点根目录：`index.html` 在根目录，报告在 `report/`。

## 方案 A：GitHub Actions 部署（推荐）

仓库已经包含 `.github/workflows/pages.yml`，推送 `main` 后自动发布。

一次性设置：

1. 打开仓库的 **Settings → Pages**；
2. 在 **Build and deployment → Source** 选择 **GitHub Actions**；
3. 推送任意提交到 `main`，或在 **Actions** 中手动运行 `Deploy static site to GitHub Pages`；
4. 工作流完成后，Pages 面板会显示站点地址，形如 `https://<用户名>.github.io/<仓库名>/`。

工作流做三件事：检出仓库、把整个目录打包为 Pages 产物、部署。它不安装任何依赖，也不执行构建命令。

权限与并发已写在文件里：

```yaml
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
```

## 方案 B：从分支部署

不使用 Actions 时：

1. **Settings → Pages → Source** 选择 **Deploy from a branch**；
2. 分支选择 `main`，目录选择 `/ (root)`；
3. 保存后等待首次发布。

两种方案不要同时启用；切换时先停用旧来源。

## `.nojekyll`

仓库根目录有一个空的 `.nojekyll`。它的作用是告诉 Pages 不要用 Jekyll 处理站点，避免以下问题：

- 以 `_` 开头的文件或目录被忽略；
- `assets/`、`data/` 中的文件被意外过滤；
- 静态文件被当成模板处理。

没有它，站点通常也能打开，但加上更稳妥。不要把 `.nojekyll` 写进 `.gitignore`。

## 路径与相对链接

站点部署在子路径下（`https://<用户名>.github.io/<仓库名>/`），因此所有链接都必须使用相对路径：

- 首页引用 `assets/css/base.css`、`report/v19.html`、`docs/...`；
- 报告引用 `../index.html` 与同目录的发行文件；
- 文档引用 `../report/v19.html`、`../data/v19.json`。

仓库内没有以 `/` 开头的绝对路径，也没有写死域名的链接，因此换域名或换仓库名都不需要改代码。`scripts/check-links.mjs` 会在本地检查这些相对路径。

`report/v19.html` 里的 `Asteria-V19-*` 链接指向外部发行文件。它们不会随仓库发布，点击会得到 404。这是预期行为；报告页顶部与链接角标已经说明它们属于外部发行文件。如果你在发布时同时上传了发行包，请把文件放在 `report/` 下，链接即可正常工作。

## 自定义域名

1. 在仓库根目录新增 `CNAME` 文件，内容为域名，例如 `asteria.example.com`；
2. 在域名服务商处添加指向 `<用户名>.github.io` 的 `CNAME` 记录；
3. 在 **Settings → Pages → Custom domain** 填入同一域名并保存；
4. 等待 DNS 检查通过，勾选 **Enforce HTTPS**。

使用自定义域名后，站点根路径变为 `/`，相对链接仍然有效，无需改动。

## 离线分发

仓库本身可以打包成离线站点：

```bash
git archive --format=zip --output asteria-site.zip HEAD
```

解压后直接打开 `index.html` 即可浏览。注意：

- `file://` 下报告的章节锚点与文档链接可以使用，但部分浏览器会限制跨文件跳转；
- Markdown 文档在浏览器中显示为纯文本，这是正常的；GitHub 上会正常渲染；
- 报告内指向发行文件的链接仍然需要发行包。

如果希望离线包更小，可以先移除 `report/v19.html` 中的内嵌底图，但那会破坏“单文件可独立阅读”，不建议默认这么做。

## 发布前检查清单

- [ ] `node scripts/validate.mjs` 全部通过；
- [ ] 本地 `python3 -m http.server 8080` 或 `node scripts/serve.mjs` 打开首页，导航与章节锚点正常；
- [ ] 手机宽度（约 390 px）下没有横向溢出，表格与卡片可读；
- [ ] 浏览器开发者工具的 Network 面板中没有任何外部域名请求；
- [ ] 断网后刷新页面，站点仍完整显示；
- [ ] 报告页顶部说明带显示正常，外部发行文件角标可见；
- [ ] 页脚署名与 `LICENSE-CONTENT` 一致；
- [ ] `.nojekyll` 存在；
- [ ] 没有把影片、原片或临时截图误提交。

## 常见问题

**页面 404，但文件明明在仓库里。**
确认 Pages 的来源设置正确，且部署的是 `main` 分支根目录；Actions 部署时检查最近一次工作流是否成功。

**样式没有加载。**
检查 `assets/css/base.css` 的路径大小写。Pages 区分大小写，本地不区分。

**字体没有生效。**
确认 `assets/fonts/` 已提交，且 `@font-face` 的 `url()` 是相对 `assets/css/` 的 `../fonts/...`。TTF 的 MIME 类型由 Pages 自动处理，无需额外配置。

**报告里的“开始远航”打不开。**
这是外部发行文件，不在仓库中。把发行包放进 `report/` 后再试。

**文档打开是纯文本。**
Pages 不会把 Markdown 渲染成 HTML；请在 GitHub 上阅读，或使用任意 Markdown 阅读器。站点不引入前端 Markdown 渲染器，以保持零依赖。

**更新后页面还是旧的。**
Pages 有缓存。等待一小段时间，或用带查询参数的地址强制刷新。不要为了绕过缓存而给资源加随机版本号，这会破坏离线一致性。
