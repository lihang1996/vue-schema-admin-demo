# UI 一致性复测

2026-12-22，Chrome 159，使用本地 `0.1.0-alpha.3`。当前安装包和摘要见[项目说明](../../README.md)。原 alpha.2 安装包保存在 `baseline/`。

## 1. CRM 客户列表和负责人选择

[窄屏旧列表](11-before-list.png)中顶栏文字折断，深色文字与浅色背景混用。[修复后](12-after-list.png)将极窄屏操作放到第二行，保留宿主青绿色。负责人控件沿用原生选择行为，和框架输入框共享高度、间距与焦点反馈。

| 主题 | 修复前 | 修复后 |
| --- | --- | --- |
| 浅色 | ![贴边箭头](01-before-light.png) | ![统一箭头](02-after-light.png) |
| 暗色 | ![白底白字](03-before-dark.png) | ![暗色选择器](04-after-dark.png) |

组织和成员下拉框在 320、390、768、1440px 各测浅色和暗色。箭头距右侧 12px，桌面高 42px，手机高 44px。负责人文字对比度浅色 12.65∶1、暗色 13.12∶1。键盘 Tab 能到达成员选择，强制颜色模式恢复原生箭头。

## 2. 校验、保存与离开

切组清空原负责人，空提交[聚焦错误字段](05-error.png)，纠正后提示消失。验证[后退保护](06-back.png)、继续编辑、审批、返回和只读身份。CRM 为模拟宿主。进入 `crm/` 运行 `npm ci --strict-peer-deps`、`npm test` 与 `npm run test:ui`。见[独立安装与浏览器](clean-crm.log)及[控件测量](ui-check.log)。

## 3. 零售登录、筛选、编辑与库存

[旧登录页](07-before-login.png)在小屏出现图案盖字。[新登录页](08-after-login.png)为文案留出空间。320、390、768、900、901、1120、1121、1440px 明暗两套主题均通过图文相交和宽度检查。脚本读取生产构建，执行 `npm run build && node docs/ui-review/login.mjs`，浏览器依赖来自 CRM。[登录日志](login-final.log)

[筛选栏](13-filter.png)、[编辑错误](10-edit.png)、[库存调整](09-adjust.png)已复核。数量和原因声明必填，错误说明仅在出现时关联。真实 HTTP 库存减少后为 9、版本 8，断网与重启读回一条流水。日志中 socket hang up 来自主动丢弃响应，测试使用临时文件。

- 根目录 `npm run check && npm run typecheck && npm test && npm run check:isolation` 及 [生产构建](build.log)。[45 项测试、17 项隔离检查](retail-final.log)。在 macOS 上用 `bash docs/t7.2-k08/clean-room.sh` [禁止读取原工作区再验收](clean-final.log)。
- `node docs/t7.5-final/ui-ux.mjs --tools crm --out <新目录>` 通过 [32 组布局、8 项键盘与焦点](retail.log)。登录页最后一次调整后另跑登录专项与库存流程。将 `docs/t7.5-final/browser.cjs` 复制到有 screenshots 子目录的临时目录，从零售根目录设置 NODE_PATH 指向 CRM 的 node_modules，运行该副本。[库存浏览器测试](inventory-final.log)
- 本轮使用 Chrome 模拟宽度和强制颜色模式。未覆盖其他浏览器、移动真机、系统展开菜单及实际读屏朗读。未发布或推送。
