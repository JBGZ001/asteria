## 这个 PR 做了什么

<!-- 一到三句话，说明改动与动机。 -->

## 所属层

- [ ] 记录层 `report/v19.html`（只做标注、排版或可访问性修订）
- [ ] 数据层 `data/v19.json`、`data/v19.schema.json`
- [ ] 社区层 `data/community.json`（补充说明、勘误提案、术语）
- [ ] 站点与文档层 `index.html`、`workbench.html`、`assets/`、`docs/`、`scripts/`
- [ ] 仓库基础设施 `.github/`、许可证、模板

## 关联 Issue

<!-- 例如 Closes #12；没有 Issue 时说明为什么可以省略。 -->

## 来源

<!-- 用共创台生成时勾选第一项，并写明导出的补丁文件名。 -->

- [ ] 由共创台 `workbench.html` 生成：补丁文件 `____________.patch`
- [ ] 手动修改

## 改动细节

<!-- 涉及数值时，请给出原文位置（章节 / 表格 / 行）与改动前后的值。 -->

## 校验

```
node scripts/validate.mjs
```

<!-- 粘贴输出。改过 data/、docs/ 或 README 时，先运行 node scripts/build-bundle.mjs。 -->

## 自查清单

- [ ] 没有改动验收记录的数据、结论或措辞
- [ ] 没有引入 CDN、网络字体、第三方脚本或追踪
- [ ] 新增链接可达，锚点存在
- [ ] 桌面与手机宽度（约 390 px）都检查过
- [ ] 键盘可以访问新增的交互元素
- [ ] 文案没有加入原文之外的判断
- [ ] 没有提交影片、原片或临时文件
- [ ] 改过 `data/`、`docs/`、`README.md` 或 `CONTRIBUTING.md` 时，已重新生成 `data/bundle.js`
- [ ] 勘误只写入 `data/community.json`，没有直接改 `data/v19.json` 的既有数值
- [ ] 提交信息符合 `类型(范围): 描述`

## 截图或补充说明

<!-- 可选。涉及版式改动时建议附截图。 -->
