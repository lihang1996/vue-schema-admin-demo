# T7.5 全量回归的证据（零售 Demo 与 CRM）

2026-12-22，在最终候选包 `lh199.123-vue-schema-admin-0.1.0-alpha.1.tgz`（已移至 `baseline/lh199.123-vue-schema-admin-0.1.0-alpha.1-t75.tgz`，当前结果见[复测](../recheck/README.md)，SHA-256 `b8238ea01b3dcc1ca794b054cd89ae69ef4b31b35765d7f6f30facb4609c1347`）上执行。完整结论在框架仓库的 `docs/phase-7/final-acceptance.md`。所有临时项目都在仓库之外，没有改动本仓库的业务数据。

| 文件 | 内容 | 复跑方式 |
| --- | --- | --- |
| `update.log` | 把 `-t74` 换成 `-t75`：两次打包（README 与 `engines` 定稿后各一次），第二次是同名替换，按显式路径 `npm install ./vendor/<文件名>` 刷新锁文件；接入约束检查 17 项通过 | 替换 `vendor/` 里的包后执行 `npm install ./vendor/<文件名>`，再 `npm run check:isolation` |
| `clean-room.log` | K07 / K08：`sandbox-exec` 禁止读取工作区，`npm ci` 后检查、类型检查、构建、隔离检查、44 项测试 | `bash docs/t7.2-k08/clean-room.sh`（Node 版本须与 `.nvmrc` 一致） |
| `browser.cjs`、`browser.log`、`screenshots/` | K08 浏览器脚本（与 `docs/t7.2-k08/browser.cjs` 相同，复制一份以免覆盖 T7.2 的截图）：正常提交 12→9、版本冲突、切区、门槛与越权与幂等、并发、断网核实与重启 | 在净室副本的根目录执行，`NODE_PATH` 指向装有 `playwright-core` 的目录 |
| `retail-checks.log` | `npm run check`、`typecheck`、`build`、`check:isolation`（17 项）、`npm test`（44 项） | 依次执行上述命令 |
| `crm-verify.log` | CRM 在仓库外的副本里 `npm ci` 后 `npm test`（先构建）：N01 与 4 组浏览器 / HTTP 验收 | 复制 `crm/` 与 `vendor/` 到临时目录后执行 `npm ci && npm test` |
| `upgrade.mjs`、`upgrade.log`、`upgrade/` | N09 原地升级（从 T7.1 原包与 T7.4 候选包）、pnpm 安装零售 Demo、Vite 7：43 项 | `node docs/t7.5-final/upgrade.mjs --tgz <候选包>` |
| `ui-ux.mjs`、`ui-ux.log`、`ui/` | 1440 / 768 / 390 × 明暗共 32 组截图与自动检查（横向溢出、越界元素、无名称控件）、8 项键盘与焦点、可访问性树快照 | `node docs/t7.5-final/ui-ux.mjs`（需要本机 Chrome 与 `playwright-core`） |
| `perf.mjs`、`perf.json`、`perf.log` | 浏览器交互性能基线（无头 Chrome、本机接口，只记录不设阈值） | `node docs/t7.5-final/perf.mjs` |
| `screenshots.log` | 两份 README 的截图在最终包上重新生成 | `node docs/t7.4-access/screenshots.mjs --out <目录>` |
| `baseline/` | T7.4 候选包 `ec6490c9…`，升级验证的起点之一 | — |

`baseline/`、`browser.cjs` 与各脚本只用于验收，不参与构建。`ui/aria-snapshot-list.yml` 是可访问性树的快照，只作辅助证据；读屏软件的实际朗读没有执行，记为未验证。
