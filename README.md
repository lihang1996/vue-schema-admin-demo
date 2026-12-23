# Vue Schema Admin Demo

**[Vue Schema Admin](https://github.com/lihang1996/vue-schema-admin) 的独立业务演示：两个接入场景，只通过公开 npm 入口使用框架。**

| 场景 | 目录 | 说明 |
| --- | --- | --- |
| 零售后台 | 仓库根目录 | 从零搭建一个完整后台：商品维护、库存巡检、真实 HTTP 接口与持久化 |
| 模拟 CRM | `crm/` | 模拟一套已有的 Vue 系统，在里面嵌入一页客户管理 |

两个场景各自锁定自己的依赖，彼此独立，可以只运行其中一个。

## 与框架的关系

这个仓库扮演“业务开发者”的角色：安装 `@lh199.123/vue-schema-admin`，写业务模型与接口映射，不引用、不修改框架源码。它同时也是框架的外部验收载体：框架的接入文档能不能只凭文档走通，由这里和框架仓库的[接入复核](https://github.com/lihang1996/vue-schema-admin/blob/HEAD/docs/t7.4-access.md)来验证。

当前候选为 `0.1.0-alpha.3`，见 [UI 对比截图与复测](docs/ui-review/README.md)。历史验收见 [alpha.2](docs/recheck/README.md) 和 [alpha.1](docs/t7.5-final/README.md)。

| 由框架提供 | 由本仓库实现 |
| --- | --- |
| 默认布局、菜单与路由 | 登录页与令牌签发 |
| 列表、筛选、分页、表单、详情页 | 商品、库存、客户全部业务规则 |
| 请求客户端、查询缓存、错误分类 | 接口路由、校验规则、控制器与服务 |
| 身份、权限裁剪与工作区切换 | 角色到能力的映射、数据范围 |
| 动作面板的容器与上下文 | 调整库存面板里的参数、预览、提交与核实 |
| 嵌入实例与样式隔离 | CRM 宿主的外壳、组织架构与审批页 |

## 页面效果

| 商品列表 | 商品详情与库存流水 |
| --- | --- |
| ![商品列表](docs/images/list.png) | ![商品详情](docs/images/detail.png) |

| 编辑抽屉 | 调整库存 |
| --- | --- |
| ![编辑抽屉](docs/images/edit.png) | ![调整库存](docs/images/adjust-stock.png) |

| 手机宽度 | 嵌入模拟 CRM |
| --- | --- |
| ![手机宽度](docs/images/mobile.png) | ![模拟 CRM](docs/images/crm.png) |

| 暗色主题 | CRM 里的自定义负责人控件 |
| --- | --- |
| ![暗色主题](docs/images/dark.png) | ![自定义负责人控件](docs/images/crm-owner.png) |

## 环境要求

| 项目 | 要求 |
| --- | --- |
| Node.js | 24.14.0（见 `.nvmrc`）。接口服务直接加载 TypeScript，Node 22.15.0 无法运行 |
| npm | 11.9.0 或更新的 11.x，锁文件由它生成 |
| 浏览器 | Chrome、Edge 或 Safari 的当前版本 |
| 操作系统 | macOS、Linux 或 Windows。自动测试与浏览器脚本在 macOS 上验收 |

安装了 nvm 时，在仓库根目录执行 `nvm use` 切换到指定的 Node。

## 安装

```sh
npm ci
```

只安装 `package-lock.json` 里锁定的依赖。框架来自 `vendor/` 里的本地 tgz（包尚未发布到 npm）：

```sh
shasum -a 256 vendor/*.tgz
```

输出应与下面的摘要一致。要运行模拟 CRM 时，再在 `crm/` 里执行一次 `npm ci`，它有自己的锁文件。

> 零售与 CRM 共用 `vendor/lh199.123-vue-schema-admin-0.1.0-alpha.3.tgz`，SHA-256 为 `caf13ea4ebfdda9dff11fca2a592daf4c3de14aad8fd5ba68268ea51f2ab6329`。

## 环境变量

服务端通过 `node --env-file-if-exists=.env` 读取根目录的 `.env`。把 [.env.example](.env.example) 复制为 `.env` 后按需修改；`.env` 不提交。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `VSA_ENV` | `local` | 环境名，对应 `config/config.<env>.ts` |
| `VSA_PORT` | `7001` | 接口服务端口；改端口时同步修改前端命令里的 `--api` |
| `VSA_DATA_FILE` | `data/demo.json` | 演示数据的持久化文件 |
| `VSA_AUTH_SECRET` | 空 | 登录令牌的签名密钥。留空时每次启动随机生成，重启后需要重新登录 |
| `VSA_DEMO_FAULTS` | 空 | 故障注入，用于演示“结果未知”。`drop-response:1` 表示下一次库存调整在落库后丢弃响应 |

## 初始化与数据重置

```sh
npm run data:init     # 数据文件不存在时写入初始数据；已存在时不改动
npm run data:reset    # 恢复初始数据（会覆盖现有数据）
```

数据文件默认在 `data/demo.json`，已被 Git 忽略。`reset` 前先停止接口服务并备份需要保留的文件；服务运行时数据在内存里，直接改文件会让两边不一致。

初始数据里，华东与华南两个工作区各有一套商品，编号相同但互不相干。库存验收依赖这几个数值：

| 工作区 | 商品 | 库存 | 版本 | 状态 |
| --- | --- | --- | --- | --- |
| 华东 | P-1001 有机燕麦片 500g | 12 | 7 | 启用 |
| 华东 | P-1003 北海道风味牛乳吐司 | 0 | 2 | 已停用 |
| 华东 | P-1007 有机鸡蛋 30 枚 | 9 | 1 | 草稿 |
| 华南 | P-1001 有机燕麦片 500g | 60 | 3 | 启用 |

## 启动零售后台

需要两个终端。终端一启动接口服务：

```sh
npm run server
```

终端二在同一目录启动开发服务：

```sh
npm run dev -- --api http://127.0.0.1:7001 --port 5173
```

打开 [商品列表](http://localhost:5173/admin/products)。页面部署在 `/admin/` 下，接口在 `/api/` 下；`--api` 让开发服务把接口请求转发给终端一的服务，两者同源。

启动顺序是先接口后页面。页面在读取到登录状态之前不会请求任何业务数据，所以先打开页面也不会出错，只是停在登录提示上。

## 演示账号与权限

在[登录页](http://localhost:5173/admin/login.html)用下面的账号登录，口令都是 `demo`，只在本机使用。

| 账号 | 角色 | 工作区 | 能做 | 不能做 |
| --- | --- | --- | --- | --- |
| `supervisor` | 仓库主管 | 华东、华南 | 调整库存、查看流水、改名称与分类 | 修改售价 |
| `operator` | 商品运营 | 华东 | 新建、编辑、改价、启停、删除没有库存流水的草稿 | 调整库存；进入华南 |

同一个商品，两个人看到的表单不一样：主管打开编辑抽屉时“售价”是只读的，并写明需要的能力；运营看不到“调整库存”。前端只负责不显示无权的入口，接口同样拒绝越权请求。

## 商品管理

用 `operator` 登录，可以在商品列表上完成一套增删改查：

1. 点“新建商品”，填写名称、分类、售价与初始库存。售价以元输入、按分保存，超过两位小数会报错而不是截断。
2. 点商品名称进入详情，或在行内点“编辑”。编辑只提交改过的字段；两个人同时编辑同一条时，后保存的一方会看到版本冲突，草稿保留，可以“基于最新版本保存”。
3. “启用”“停用”改变状态。状态不出现在表单里，只能通过动作改变。
4. 只有草稿、且没有任何库存流水的商品才能删除。
5. 切换到“库存巡检”页签，只看编号、名称、库存与状态，列表默认只显示启用且库存低于门槛 15 的商品。

库存不能在表单里直接改。新增时填的初始库存之后，只能通过“调整库存”动作修改。

## 库存调整与并发冲突

用 `supervisor` 登录华东：

1. 点“有机燕麦片 500g”进入详情，选择“调整库存”。
2. 选择“减少”，数量填 3，写明原因。对话框里实时预览：12 → 9。确认之前列表与详情都不会变。
3. 点“确认减少 3 件”。写入带版本号：服务端发现记录还是版本 7 才接受，返回库存 9、版本 8，面板关闭，详情与流水刷新。

要演示版本冲突，开两个标签页都用主管身份打开 P-1001 的调整面板，先后提交：第二个提交带着过期的版本 7，服务端返回 409，界面保留已填的内容并展示最新库存，可以“按最新库存重新预览”后再提交。

要演示“结果未知”，用故障注入启动接口服务：

```sh
VSA_DEMO_FAULTS=drop-response:1 npm run server
```

下一次调整在服务端落库之后被切断响应。页面显示“结果尚未确认”，不会换一个新的操作重复提交；点“重新核实”，业务代码按原操作标识查询回执，查到后显示库存 9、版本 8，并标明“已核实”。这个演示验证的是：网络中断时不会重复扣减。

> 复测前先 `npm run data:reset`。重启服务回读与断网核实的过程中不要重置数据。

## 模拟 CRM

`crm/` 是一套独立的 Vue 应用，扮演“已经上线的 CRM”：有自己的 Vite 配置、Element Plus 与 Vue Router 版本、模拟单点登录、组织架构、请求封装和审批页。它在“客户管理”路由里嵌入框架的一页。

```sh
cd crm
npm ci
npm run dev
```

打开 [http://localhost:5173/](http://localhost:5173/)，选择一个身份。开发与预览服务内置了模拟接口（`/crm-api/`），不需要另外启动后端。

| 身份 | 能做 |
| --- | --- |
| 华东销售 | 筛选、翻页、查看详情、申请转移负责人 |
| 华南外包（只读） | 只能查看，没有“申请转移” |

可以核对的几件事：

- 顶栏、左侧导航、登录与“客户转移审批”页都是宿主自己的；只有“客户管理”里的那一页由框架渲染，品牌色跟随宿主。
- 客户编号 `00123` 与 `123` 是两条不同的记录；电话在服务端脱敏后返回。
- 点“申请转移”，在抽屉里先选小组再选成员。切换小组会清空已选成员；不选成员不能保存。
- 保存后进入宿主的审批页，点“返回客户列表”，筛选与页码都还在。
- 切换到只读身份后，看不到上一个账号的任何客户。

`crm/README.md` 里有这个宿主的目录结构与接入说明。

## 目录结构

```text
.
├── serve.ts                  接口服务入口
├── config/                   应用配置；config.local.ts 只在服务端读取
├── model/product/            商品模型与库存巡检视图
├── app/
│   ├── main.ts               页面入口
│   ├── create-app.ts         接线：模型、接口映射、会话、面板
│   ├── session.ts            会话来源：读取登录页保存的令牌
│   ├── api/product.ts        商品接口映射（数据提供器）
│   ├── panels/               调整库存面板、库存流水侧列
│   ├── router/               接口路由
│   ├── router-schema/        写接口的校验规则
│   ├── controller/           认证、商品、回执
│   ├── service/              认证与商品的业务规则
│   ├── middleware/           认证与工作区
│   └── extend/store.ts       JSON 文件存储
├── server/                   演示数据、身份、查询解析、故障注入
├── shared/contract.ts        前后端共用的能力键、请求头与数据形状
├── public/login.html         登录页
├── scripts/                  数据初始化、重置与隔离检查
├── test/                     自动化测试
├── vendor/                   框架的本地 tgz
├── docs/                     各阶段的审查、验收记录与截图
└── crm/                      模拟 CRM（独立依赖）
```

## 查找业务模型与接口

| 想看什么 | 位置 |
| --- | --- |
| 商品有哪些字段、在哪些场景出现 | [model/product/model.ts](model/product/model.ts) |
| 库存巡检视图的列与动作 | [model/product/view/stock-check.ts](model/product/view/stock-check.ts) |
| 列表、详情、写入怎样调用接口 | [app/api/product.ts](app/api/product.ts) |
| 能力键、请求头名、数据形状 | [shared/contract.ts](shared/contract.ts) |
| 谁能做什么 | [app/service/auth.ts](app/service/auth.ts) 里的角色到能力的映射 |
| 接口一览 | [app/router/api.ts](app/router/api.ts) |
| 库存调整的参数、预览与核实 | [app/panels/adjust-stock.vue](app/panels/adjust-stock.vue) |
| CRM 的客户模型与嵌入页面 | [crm/src/model.ts](crm/src/model.ts)、[crm/src/Embedded.vue](crm/src/Embedded.vue) |

## 新增一个业务模块

以“供应商”为例，页面部分只需要两个文件：

1. 新建 `model/supplier/model.ts`，默认导出 `defineResource({ id: 'supplier', … })`。菜单会自动出现。
2. 新建 `app/api/supplier.ts`，默认导出带 `list` 方法的数据提供器。文件名就是模型里的 `provider`。

开发服务会监视这两个目录，保存后终端报告资源数或诊断。如果接口也由本仓库的 Fastify 服务提供，再加路由、校验规则、控制器与服务各一个文件；如果对接已有后端，到这一步就完成了。完整写法见框架的[模型](https://github.com/lihang1996/vue-schema-admin/blob/HEAD/docs/model.md)与[数据提供器](https://github.com/lihang1996/vue-schema-admin/blob/HEAD/docs/data-provider.md)文档。

## 替换为自己的业务 API

页面只和 `app/api/*.ts` 打交道。把其中的请求地址、参数名与返回结构换成你的后端，页面不用改：

- 后端的分页是 `offset` / `limit`，返回是 `{ items, total }`：在 `list` 里换算。
- 后端需要登录态：改 `app/session.ts`，让它读你的会话接口并在 `headers()` 里带上凭证。
- 后端在另一个域名：开发与预览时用 `vsa dev --api <地址>` 转发，生产环境由网关配置跨域。

如果不再需要本仓库的接口服务，可以删除 `serve.ts`、`app/controller`、`app/service` 等服务端目录，并从 `package.json` 里去掉 `fastify`。

## 更新框架依赖

框架目前通过 `vendor/` 里的 tgz 安装。拿到新的 tgz 后：

```sh
shasum -a 256 vendor/<新包>.tgz     # 先核对交付方给出的摘要
```

1. 把新包放进 `vendor/`，旧包移到 `docs/` 下对应的基线目录保存。
2. 根目录和 `crm/` 分别修改 `package.json`，使用 `file:vendor/文件名` 和 `file:../vendor/文件名`。
3. 在两个目录分别执行 `npm install` 更新各自的锁文件。换文件名是为了让 npm 重新读取安装包：文件名不变、只替换内容时，版本号与路径都没变，`npm install` 不会更新，已安装的仍是旧包。确实要同名替换时，执行 `npm install ./vendor/<文件名>`（或 `npm update @lh199.123/vue-schema-admin`）让锁文件的 integrity 随包更新；删掉 `node_modules` 再 `npm install` 没有用，npm 会按锁文件里的旧 integrity 从缓存还原旧包。
4. 根目录运行 `npm run check && npm run typecheck && npm run build && npm test && npm run check:isolation`。在 `crm/` 中运行 `npm test`。
5. 交付时保留新包、两份清单和两份锁文件，更新本文摘要。

版本号相同的包内容也可能不同，所以一律以 SHA-256 区分。`npm run check:isolation` 会把已安装内容与 tgz 逐文件比对，升级没有生效时会直接判失败。

框架发布到 npm 后，把依赖改成版本号并删除 `vendor/` 即可。

## 检查与构建

```sh
npm run check             # 模型与配置
npm run typecheck         # 前端（vue-tsc）与服务端（tsc）类型检查
npm test                  # 自动化测试，使用独立的临时数据文件
npm run build             # 生产构建到 dist/
npm run check:isolation   # 检查依赖、安装包和本次构建产物
npm run preview -- --api http://127.0.0.1:7001 --port 4173
```

生产预览在 [http://localhost:4173/admin/](http://localhost:4173/admin/)。部署时把 `dist/` 放在 `/admin/` 路径下，并让静态服务器把该路径下的未知地址回退到 `index.html`；接口仍在 `/api/`。

## 常见问题

| 现象 | 处理 |
| --- | --- |
| `npm run server` 报读不到演示数据文件 | 先运行 `npm run data:init` |
| 登录页提示“连不上接口服务” | 先在另一个终端运行 `npm run server` |
| 重启服务后要重新登录 | 没有配置 `VSA_AUTH_SECRET`，令牌密钥每次启动随机生成 |
| `npm run data:reset` 提示服务正在运行 | 先停止接口服务再重置 |
| 调整库存后页面提示“结果尚未确认” | 用了故障注入。按“重新核实”查看结果 |
| 端口 7001 或 5173 被占用 | 用 `VSA_PORT` 与 `--port`、`--api` 改端口 |
| `crm` 与零售的端口冲突 | 两个开发服务默认都用 5173，给其中一个加 `--port` |

## 演示环境与正式环境的区别

| 方面 | 本演示 | 正式环境 |
| --- | --- | --- |
| 认证 | 本机的演示账号，口令写在登录页上；令牌由随机密钥签名 | 企业单点登录或网关鉴权，密钥放在密钥管理里 |
| 数据 | 初始的 8 个华东商品与 3 个华南商品，可以随时重置 | 真实业务数据，迁移与备份由业务负责 |
| 存储 | 单进程的 JSON 文件：整份读入内存，写入串行落盘。只支持一个服务进程写同一个文件 | 数据库与事务 |
| 接口 | Fastify 路由与校验规则是真实实现，但没有限流、审计与监控 | 按需要补齐 |
| CRM | 模拟单点登录、进程内存里的数据、只到“待审批”为止 | 真实 SSO 与客户数据库 |
| 故障注入 | `VSA_DEMO_FAULTS` 会主动丢弃响应 | 不要开启 |

演示用的认证、数据与存储只用于本机验证，不能直接用于生产。
