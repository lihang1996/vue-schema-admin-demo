# T7.3 验收 · 2026-12-21

结论：模拟 CRM 宿主通过。工作区没有真实企业 CRM，本轮在 Demo 的 crm/ 单独建立 Vue 宿主、登录、组织树、请求客户端、账号缓存、审批路由与 HTTP 服务。仅供本地演示，身份选择模拟 SSO，数据仅在服务进程内保存，审批演示止于待审批。不将结果外推至生产 SSO 或客户数据库。

使用 Node 24.14.0、Chrome 159，1440 × 960。CRM 独立锁定 Element Plus 2.11.7、Vue Router 4.5.1，零售仍为 2.14.9、4.6.5。框架版本 0.1.0-alpha.1，vendor 下后缀 -crm.tgz，SHA-256 为 510bd0cff9854b1b629253d7af9b354a45f49c4055d5d0b20db77f35ac83522d。锁文件完整性已复核。原零售 -k08.tgz 保留。

## 复测

- 在临时目录仅复制 crm 源文件、清单、锁文件及同级 vendor。进入 crm 后执行 npm ci --offline --strict-peer-deps --no-audit --no-fund、npm ls --depth=0、npm run build、npm test，均通过。首次无缓存时去掉 --offline。浏览器默认使用本机 Chrome，可指定 CHROME_PATH。见 [clean.log](clean.log)。
- 在 crm 执行 node entries.mjs。三个临时目录分别严格安装核心、服务端和前端依赖，tsc 严格检查，根及服务端在 Node 导入，前端通过 Vite 打包 JS 和 CSS。原先直接使用 Node 导入浏览器入口无法解析 CSS，改为实际浏览器构建链并由 Chrome 验证。见 [entries.log](entries.log)。
- 框架 pnpm typecheck、改动文件 ESLint、pnpm test（230/230）、pnpm build 和 pnpm pack --pack-destination artifacts/t73 通过。见 [framework.log](framework.log)、[build.log](build.log)。未重新检查全仓历史原型 lint。
- 原零售仓库 npm run typecheck、npm test（41/41）、npm run check:isolation（17/17）通过，使用原 K08 包。本次没有替换其依赖或重跑全量发布验收。

## 核心结果

| 检查 | 实测 |
| --- | --- |
| N01 | [名册](directory.png) 从根入口编译列，用宿主表格显示 43 行，进入客户管理前没有请求 Embedded JS |
| N03 | 未安装 Fastify 的 CRM 用公开 pages 入口和样式挂载。独立核心和服务端不安装 Vue。Vue Router 4.6.5 声明在 exactOptionalPropertyTypes 下报 TS2430，模拟宿主改用 4.5.1 后保持 skipLibCheck=false 通过 |
| 分页 | [客户管理](customers.png) 筛选为 41 条，第 2 页 offset=20、limit=20。客户 222 发起转移后进入宿主待审批页，返回恢复筛选和第 2 页 |
| 负责人 | [组织选人](owner.png) 切组清空旧值，必填失败不发请求。首次发现更正后错误仍显示，已修复框架编辑抽屉并加断言。新包复测错误消失，只提交成员 ID b1 和版本 1 |
| 身份 | 00123、123 命中不同详情。详情中模拟过期凭证触发真实 HTTP 401，换号后同编号显示华南数据，监测旧 DOM 和延迟响应无串用。列表、详情、导出响应电话脱敏并禁用 HTTP 缓存 |
| 权限与卸载 | [只读详情](guest.png) 无编辑入口，直接写返回 403，无效成员返回 422。卸载后框架根节点清除，宿主工作台和名册可用，顶栏样式抽查一致 |
