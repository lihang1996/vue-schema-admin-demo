# Vue Schema Admin 零售 Demo

T7.2 已通过 K08 验收。这个独立项目用同一个商品模型提供商品维护和库存巡检，浏览器通过 HTTP 访问 Fastify。见[审查和验收报告](docs/t7.2-k08/README.md)。

## 在本机启动

使用 Node 24.14.0 和 npm 11.9.0。安装了 nvm 时可在仓库根目录执行 `nvm use`。服务端直接加载 TypeScript，Node 22.15.0 的默认配置无法运行。

终端一运行以下命令。初始化会保留已存在的文件。

```sh
npm ci
npm run data:init
npm run server
```

终端二在同一目录运行开发服务。

```sh
npm run dev -- --api http://127.0.0.1:7001 --port 5173
```

打开 [商品列表](http://localhost:5173/admin/products)。如需切换账号，打开[登录页](http://localhost:5173/admin/login.html)。两个演示账号的密码均为 `demo`，仅供本机使用。

| 账号 | 工作区 | 可验证的操作 |
| --- | --- | --- |
| supervisor | 华东、华南 | 调整库存、查看流水，不能改价。华南不可编辑商品资料 |
| operator | 华东 | 新建、编辑、改价、启停、删除没有库存流水的草稿。不能直接扣库存 |

使用主管登录华东，点击「有机燕麦片 500g」进入详情，选择调整库存，减少 3 件并写明原因。初始库存 12、版本 7，确认后应为 9、版本 8。切到华南，同编号商品仍为 60、版本 3。

## 配置与恢复

默认配置直接可用。需要修改时复制 [.env.example](.env.example) 到 `.env`，不要提交。服务端读取 `VSA_ENV=local` 和 `VSA_PORT=7001`，改端口时同步修改前端的 `--api`。不设置 `VSA_AUTH_SECRET` 时每次启动生成随机密钥，重启后重新登录。

- `VSA_DATA_FILE` 默认指向 `data/demo.json`。JSON 存储只支持一个服务进程写同一文件。重置会覆盖数据，先停止服务并备份需要保留的文件，再运行 `npm run data:reset`。使用新标签页复测，避免沿用旧会话的核实提醒。
- 模拟断网时用 `VSA_DEMO_FAULTS=drop-response:1 npm run server` 启动。成功写入后第一次响应被丢弃。点击「稍后处理」，从详情侧栏重新核实。此时代理报告连接断开符合预期。重启时沿用同一数据文件，不要重置。
- 待核实提醒只保存在当前标签页的 sessionStorage，按账号和工作区隔离。服务端回执和流水随数据文件持久化。

## 代码与验证

商品定义及巡检视图在 `model/product/`。接口映射在 `app/api/product.ts`，动作面板在 `app/panels/`。服务入口为 `serve.ts`，路由在 `app/router/api.ts`，写入规则在 `app/service/product.ts`，单进程事务队列在 `app/extend/store.ts`。

```sh
npm run check
npm run typecheck
npm run build
npm run check:isolation
npm test
npm run preview -- --api http://127.0.0.1:7001 --port 4173
```

生产预览访问 [本机后台](http://localhost:4173/admin/)。先构建再测试以覆盖生产样式检查。测试使用独立临时文件。

## 框架包

清单和锁文件引用 `vendor/lh199.123-vue-schema-admin-0.1.0-alpha.1-k08.tgz`。框架通过公开入口和样式接入，禁止源码别名或链接。使用 `shasum -a 256 vendor/*.tgz` 对照[验收摘要](docs/t7.2-k08/README.md)。缺包时从本次交付恢复相同文件。重新构建的包可能有不同摘要，应显式更新文件名、依赖与锁文件，重跑隔离检查。T7.1 旧包保留在 `docs/t7.1-k07/baseline/`，不会参与安装。
