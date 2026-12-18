# T7.1 · K07 独立安装验收记录

任务号 T7.1，用例 K07（空仓库安装、加载样式、断开源码、检查锁文件与 tgz）。执行日期 2026-12-18。结果区分「通过 / 失败 / 未执行 / 模拟」，没有执行的项目不写结论。

## 环境

| 项 | 值 |
| --- | --- |
| 机器 | macOS（darwin 27.2.0，arm64） |
| Node / npm | 22.15.0 / 10.9.2（`.nvmrc` 指向 22） |
| pnpm | 10.33.0（只在框架仓库使用） |
| 浏览器 | ZCode 桌面端内置浏览器，视口 1440 × 900，DPR 1 |
| 框架包 | `lh199.123-vue-schema-admin-0.1.0-alpha.1.tgz`，192143 字节，100 个文件 |
| SHA-256 | `4631a89d467f89337ae712b30c001e10bb227e9e693c439288977a153dfdb74e` |
| SHA-512（锁文件 integrity） | `QrxhNKM0sNWtsl79W5eeQJWqDHJa3PNzPLkR04Sw2jCUqrDR2CPzyujXsEy3hnnEGC5/3OWVpiP/bM/KHSpn5A==` |
| 包的来源 | 框架仓库 `stage-7-demo`，代码基线 `8e5d098`。代码与该提交一致；包内 `README.md` 取自工作区，带着两处未提交的进度说明修改 |

## 结果总表

| 编号 | 检查项 | 预期 | 实际 | 结果 |
| --- | --- | --- | --- | --- |
| 0.1 | 框架 `pnpm typecheck` | 通过 | 通过 | 通过 |
| 0.2 | 框架 `pnpm lint` | 通过 | 25 个错误，全部在未跟踪的 `docs/prototypes/shared/app.js` 与 `data.js` | 失败（既有问题，与 T7.1 无关，未改动） |
| 0.3 | 框架 `pnpm test` | 全部通过 | 22 个文件 229 项全部通过 | 通过 |
| 0.4 | 框架 `pnpm build` | 通过 | 8 个导出目标全部存在 | 通过 |
| 0.5 | 框架 `pnpm pack:tgz` | 产出 tgz | 产出上表的 tgz | 通过 |
| 0.6 | 框架 `pnpm verify:consumers`（Node 22.15.0） | 9 个环境全部通过 | 8 个通过；E4 纯服务端失败 | 失败 |
| 0.7 | 同一脚本在 Node 24.14.0 下复测（npm 10.9.2、pnpm 10.33.0 不变） | 9 个环境全部通过 | 9 个全部通过 | 通过 |
| 1 | K07 空仓库安装 | 仅凭 Demo 文件与 vendor tgz 按锁文件安装成功 | 沙箱内 `npm ci` 成功，61 个包 | 通过 |
| 2 | K07 断开源码 | 构建进程读不到框架源码仍能完成 | 沙箱拒绝读取整个工作区；读框架 `package.json`、列工作区均返回 `Operation not permitted`；其后的安装、检查、构建、服务全部在该沙箱内完成 | 通过 |
| 3 | K07 加载样式 | 页面样式来自已安装的包 | 预览：一份样式表 427 条规则；开发：注入三份样式，其中一份来自已安装包的 `dist/style.css`。根节点背景 `rgb(246, 244, 239)`，`--vsa-primary #c2410c`；暗色下 `--vsa-bg #161412`、`--vsa-primary #f07a45` | 通过 |
| 4 | K07 检查锁文件与 tgz | 只有一个框架包，来源、摘要、解析路径、软链都合规 | `check:isolation` 安装后 14 项、构建后 15 项全部通过 | 通过 |
| 5 | 检查脚本能否发现违规 | 每种违规都被判失败 | 六种违规各自触发对应检查项；复原后全部通过 | 通过 |
| 6 | `vsa check` / `tsc --noEmit` / `vsa build` | 通过 | 通过；产物与 Demo 目录内的构建逐文件一致（3 个文件） | 通过 |
| 7 | 打开页面 | 页面正常渲染、无诊断页 | 预览与开发服务均显示外壳、菜单、页头、筛选栏与空态；无诊断页、无错误浮层 | 通过 |

模拟项：无。`app/api/product.ts` 固定返回空列表，是 T7.1 的既定状态（T7.2 换成真实 HTTP），不是对后端的模拟，也不构成业务验收。

## 命令

框架仓库（`vue-schema-admin/`）：

```sh
git status -sb && git log -1 --oneline            # stage-7-demo，8e5d098
pnpm typecheck && pnpm lint && pnpm test && pnpm build
pnpm pack:tgz
pnpm verify:consumers                              # Node 22.15.0：E4 失败
PATH=<Node 24 的 node，npm 与 pnpm 仍用 10.9.2 / 10.33.0> node scripts/verify-consumers.mjs   # 9 个环境通过
```

Demo 仓库（`vue-schema-admin-demo/`）：

```sh
npm install --no-audit --no-fund                   # 生成 package-lock.json
npm run check && npm run typecheck && npm run build
npm run check:isolation
npm run preview -- --port 4182                     # GET /admin/products → 200
npm run dev -- --port 5182                         # GET /admin/products → 200
```

干净目录（[clean-room.sh](clean-room.sh)，实际执行的原样脚本）：

```sh
mktemp -d -t vsa-k07                               # 工作区之外的空目录
rsync -a --exclude /.git --exclude /node_modules --exclude /dist <Demo>/ <干净目录>/
sandbox-exec -f deny-workspace.sb <每一步命令>
```

沙箱里的命令依次为：`/bin/cat <框架>/package.json`（应失败）、`/bin/ls <工作区>`（应失败）、`npm ci --no-audit --no-fund`、`npm run check:isolation`、`npx vsa check`、`npx tsc --noEmit`、`npx vsa build`、`npm run check:isolation`、`npx vsa preview --port 4181`、`npx vsa dev --port 5181`。完整输出见 [clean-room.log](clean-room.log)、[preview.log](preview.log)、[dev.log](dev.log)。

隔离方式：[deny-workspace.sb](deny-workspace.sb) 用 macOS `sandbox-exec` 禁止读取整个 `Vue-Schema-Admin-Workspace`。没有重命名、移动或删除框架目录。它证明的是「这些命令在读不到框架源码时仍能完成」，依赖的是 Node 从干净目录向上查找 `node_modules` 时不会经过工作区。

## 证据文件

| 文件 | 内容 |
| --- | --- |
| [clean-room.log](clean-room.log) | 干净目录里每条命令、退出码与完整输出 |
| [clean-room.sh](clean-room.sh)、[deny-workspace.sb](deny-workspace.sb) | 实际执行的脚本与沙箱配置 |
| [preview.log](preview.log)、[dev.log](dev.log) | 沙箱内预览与开发服务的启动输出 |
| [isolation-check-in-demo.log](isolation-check-in-demo.log) | Demo 目录内 `check:isolation` 的 15 项输出 |
| [pack.log](pack.log)、[tgz-manifest.txt](tgz-manifest.txt) | 打包输出、摘要与 100 个文件的清单 |
| [verify-consumers-node22.15.0.log](verify-consumers-node22.15.0.log)、[consumer-report-node22.15.0.json](consumer-report-node22.15.0.json) | Node 22.15.0 下的消费验证（E4 失败） |
| [verify-consumers-node24.14.0.log](verify-consumers-node24.14.0.log)、[consumer-report-node24.14.0.json](consumer-report-node24.14.0.json) | Node 24.14.0 下的消费验证（全部通过） |
| framework-baseline/ | 框架仓库的 `pnpm typecheck`、`lint`、`test`、`build` 输出 |
| screenshots/01-preview-light-1440.png | 生产预览，浅色，1440 宽 |
| screenshots/02-preview-dark-1440.png | 生产预览，暗色。只在浏览器运行时给实例根节点加了 `data-vsa-theme="dark"`，截图后已恢复，仓库代码未改 |
| screenshots/03-preview-light-filter-1440.png | 生产预览，点击「筛选」后的筛选栏（上部 420 像素） |
| screenshots/04-dev-light-1440.png | 开发服务，浅色，1440 宽 |

## 发现的问题

**E4 纯服务端消费环境在 Node 22.15.0 下失败。** 框架服务端默认用 Node 原生 `import()` 加载 `config/config.<env>.ts` 等文件，依赖 Node 默认开启的 TypeScript 类型剥离。Node 22.15.0 上该功能默认未开启，报 `Unknown file extension ".ts"`；只换成 Node 24.14.0 后 9 个环境全部通过。框架单测通过是因为测试传入了自己的 `importModule`，没有走原生导入。包声明的 `engines.node >=20.19.0` 对服务端入口偏宽。本次没有改动框架，处理方式待定；T7.2 的接口服务会直接遇到这个问题。

## 未执行

- pnpm 安装 Demo、清空 npm 缓存后的安装、其他操作系统与 CI。干净目录验证用的是本机 npm 缓存。
- Node 20 与 24 下运行 Demo 自身的命令。
- 移动端与窄屏、键盘路径、屏幕阅读器、控制台报错的逐条采集（只确认了没有诊断页与错误浮层）。
- 真实 HTTP、持久化、初始化与重置、CRM 接入、从上一版 tgz 升级。
- 从 npm 安装已发布版本。
- 上一阶段 tgz：工作区里没有旧包，升级路径的基线只能从阶段 6 提交 `2112bba` 另行构建。
