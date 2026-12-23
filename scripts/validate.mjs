/**
 * 总校验入口：依次运行内容校验与链接校验。
 * 用法：node scripts/validate.mjs
 */
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const scripts = [
  "scripts/check-content.mjs",
  "scripts/check-links.mjs",
  "scripts/check-cocreation.mjs",
];
let failed = 0;

for (const script of scripts) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(`../${script}`, import.meta.url))], {
    stdio: "inherit",
  });
  if (result.status !== 0) failed += 1;
}

if (failed) {
  console.error(`\n校验未通过：${failed} 个脚本报错。`);
  process.exit(1);
}
console.log("\n全部校验通过。");
