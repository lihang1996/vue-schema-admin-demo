# 模拟 CRM 宿主

这个目录是一套独立的 Vue 3 应用，扮演“已经上线的 CRM”。它在“客户管理”路由里嵌入 [Vue Schema Admin](https://github.com/lihang1996/vue-schema-admin) 的一页，用来验证框架可以接进一个不从零开始、并且保留自己技术选型的系统。

它是模拟环境：单点登录、组织架构、客户数据与审批都只在本机演示，数据保存在进程内存里，审批止于“待审批”。验收记录见 [docs/t7.3-crm/acceptance.md](../docs/t7.3-crm/acceptance.md)。

## 运行

需要 Node 24.14.0 与 npm 11.x。

```sh
npm ci
npm run dev
```

打开 [http://localhost:5173/](http://localhost:5173/)，选择身份后进入“客户管理”。模拟接口（`/crm-api/`）挂在开发与预览服务里，不需要另外启动后端。

| 身份 | 能做 |
| --- | --- |
| 华东销售 | 筛选、翻页、查看详情、申请转移负责人 |
| 华南外包（只读） | 只能查看 |

端口被占用时执行 `npm run dev -- --port 5180`。零售后台的开发服务默认也用 5173，两者不要同时启动，或者给其中一个换端口。

## 检查与构建

```sh
npm run build          # 先 vue-tsc --noEmit（skipLibCheck 为 false），再用宿主自己的 Vite 配置构建
npm run preview
npm run test:ui        # 4 种宽度 × 2 种主题，检查下拉框、对比度、焦点与高对比模式
npm test               # 自动化验收：启动预览服务与 Chrome，走完整个流程并做 HTTP 检查
```

`npm run test:ui` 默认写入 `../docs/ui-review/controls/`，可用 `CRM_UI_EVIDENCE` 指定其他目录。完整结果见[对比截图与验收](../docs/ui-review/README.md)。`npm test` 把截图写入 `../docs/recheck/crm/`，日志输出到终端。可用 `CRM_EVIDENCE` 设置截图目录，`CHROME_PATH` 指定 Chrome。执行 `node perf.mjs` 可单独构建并测试 50 行 12 列样本。

## 宿主保留了什么

| 宿主原有的 | 嵌入后 |
| --- | --- |
| `vite.config.ts`、`index.html`、`package.json` 里的版本 | 不变。Element Plus 2.11.7 与 Vue Router 4.5.1 是宿主自己的选择，框架沿用 |
| 路由（哈希模式）与导航 | 不变。嵌入实例把自己的页面状态写进地址栏参数 `vsa.customers` |
| 模拟单点登录与请求封装（`src/host.ts` 的 `request`） | 沿用。凭证由宿主客户端附加，换号后迟到的响应被丢弃 |
| 主题与全局样式 | 不变。框架样式只作用于 `.vsa-app`，品牌色由 `.embedded .vsa-app` 上的变量覆盖 |
| 审批页（`/approval/:id`） | 不变。客户页保存后跳到这里，返回时筛选与页码恢复 |

## 目录

```text
crm/
├── index.html
├── vite.config.ts          宿主的 Vite 配置；开发与预览时把模拟接口挂在 /crm-api
├── api.ts                  模拟接口：单点登录、客户列表、申请转移；服务端脱敏
├── src/
│   ├── main.ts             入口与路由（哈希模式）
│   ├── Host.vue            外壳：登录、顶栏、导航、工作台、审批页
│   ├── host.ts             组织架构、当前账号、请求封装
│   ├── model.ts            客户模型
│   ├── Embedded.vue        嵌入实例：客户管理页
│   ├── Owner.vue           组织选人控件
│   └── Directory.vue       客户名册：只用根入口编译出列，用宿主自己的表格显示
├── verify.mjs              自动化验收
├── entries.mjs             三个入口各自独立安装与解析的检查
└── README.md
```

## 嵌入是怎么写的

全部在 [src/Embedded.vue](src/Embedded.vue) 里：

1. 路由组件挂载时 `createAdminApp({ … })` 并 `mount` 到一个容器，卸载时 `dispose()`。
2. 传 `urlKey: 'customers'`：只渲染内容区，不渲染框架的导航栏。
3. `models` 与 `providers` 用手写的对象，键按约定书写（`model/customer/model.ts`、`app/api/customer.ts`）。宿主没有 `model/` 目录，所以不用 `import.meta.glob`。
4. `controls` 注册“组织选人”控件，对应模型里负责人字段的 `form.control: 'org-person'`。两个原生下拉框复用框架 `vsa-input`，明暗配色由宿主变量映射到嵌入实例。
5. `session` 包装宿主内存里的当前账号；只读账号的 `abilities` 里没有 `customer.transfer`，页面就没有“申请转移”。
6. 数据提供器把 CRM 的 `offset` / `limit` 分页与 `{ payload: { items, count } }` 返回翻译成框架的契约，宿主的错误对象转成 `RequestError`。
7. 外层 `Host.vue` 按账号的 `key` 重建外壳：换号时旧实例被卸载，不会把上一个账号的数据带给下一个。

“申请转移”保存后只写入待审批人，不直接改变归属；页面随即跳到宿主的审批页，这是业务流程，由宿主实现。

## 可以核对的现象

- 进入“客户管理”之前，浏览器没有加载嵌入页面的代码；客户名册只用根入口，用宿主自己的表格显示。
- 列表请求是 `offset` / `limit` 分页。
- 客户编号 `00123` 与 `123` 是两条不同的记录；电话由服务端脱敏后返回，响应禁止缓存。
- 申请转移时切换小组会清空已选成员；不选成员不能保存，更正后错误提示消失。
- 转移草稿未保存时，浏览器后退、宿主菜单跳转和主动换号都会要求确认。取消保留负责人，放弃才退出。
- 离开“客户管理”后，页面上没有残留的框架节点，宿主顶栏样式不变。
- 换成只读身份后，没有“申请转移”，直接调用写接口返回 403。

## 限制

- 单点登录是选择一个身份，没有真实的账号体系；凭证只是进程内存里的随机值。
- 数据在进程内存里，重启即重置。
- 审批只到“待审批”，没有审批通过的流程。
- 框架通过 `../vendor/` 里的本地 tgz 安装，与零售后台共用同一份包。
- Vue Router 固定在 4.5.1：4.6.5 的类型声明在 `exactOptionalPropertyTypes` 加 `skipLibCheck: false` 时报 `TS2430`，与框架无关。
