# 零售与 CRM 本地验收

2026-12-22，两套应用共用 `0.1.0-alpha.2`。该历史包已归档至 `../ui-review/baseline/`。当前版本见[UI 复测](../ui-review/README.md)。未发布 npm，未推送 GitHub。生产预览使用本机 Chrome，库存测试使用临时 JSON 文件，CRM 使用模拟账号和内存数据。

| 范围 | 实测结果 | 证据 |
| --- | --- | --- |
| 零售 | 44 项测试及 17 项接入检查通过，沙箱禁止读取原工作区后重新安装通过 | [本地](demo.log) · [净室](clean.log) |
| 库存 | 12 / v7 → 9 / v8，门槛 15 不变、10 增加 1，断网核实后仅一条流水 | [浏览器](browser.log) · [断网](inventory/19-reviewed-unknown.png) · [核实](inventory/20-reviewed-verified.png) |
| CRM | 保留草稿、审批、脱敏、切号及卸载通过，独立副本也通过 | [后退确认](crm/back-guard.png) · [本地](crm.log) · [独立安装](clean-crm.log) · [入口](entries.log) |
| 兼容 | 三个旧包两种升级方式、pnpm 与 Vite 7 合计 65 项通过 | [升级](upgrade.log) |
| UI | 32 组布局、8 项焦点与键盘通过，未实测读屏软件 | [布局](ui.log) · [截图目录](ui/) |
| 本机性能 | 50 行 12 列生产构建与 8 条真实 HTTP 样本分开记录 | [宽表](perf.json) · [零售](retail-perf.json) |

启动见[零售](../../README.md)和[CRM](../../crm/README.md)。按各自锁文件执行 `npm ci`。零售执行 `npm run check && npm run typecheck && npm run build && npm test && npm run check:isolation`，CRM 执行 `npm test && node entries.mjs && node perf.mjs`。在 macOS 上从仓库根运行 `bash docs/t7.2-k08/clean-room.sh`。升级脚本需要外部示例素材，可用 `--docs` 指向框架的 docs 目录，应用安装和运行无需框架源码。
