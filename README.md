# 多店铺运营后台

一个团队同时经营京东、淘宝、拼多多三家店铺时用的后台：看经营数据、管商品、处理订单、查客户。三家店共用一套页面，各自的差异用配置区分。

基于 [Elpis](https://github.com/lihang1996/vue-schema-admin) 搭建，同时也是它的示例项目。

![经营概览](docs/images/overview.png)

| 订单管理 | 订单详情 |
| --- | --- |
| ![订单管理](docs/images/order.png) | ![订单详情](docs/images/order-detail.png) |

## 功能

| 模块 | 内容 | 京东 | 淘宝 | 拼多多 |
| --- | --- | :-: | :-: | :-: |
| 经营概览 | 昨日成交、30 天走势、待处理事项、销售排行 | ✓ | ✓ | ✓ |
| 商品管理 | 查询、新增、编辑、删除，库存不足 7 天销量时预警 | ✓ | ✓ | ✓ |
| 订单管理 | 查询、详情、发货 | ✓ | ✓ | ✓ |
| 客户管理 | 查询、会员等级、客服备注 | ✓ | ✓ | ✓ |
| 店铺设置 | 店铺资质、发货与售后规范 | ✓ | | |
| 营销活动 | 优惠券（选满减或折扣，填的内容不同）、限时购 | | ✓ | |

## 运行

需要 Node.js 20.19 以上（20.x）或 22.12 以上。框架从相邻目录引用，两个仓库要放在一起：

```bash
git clone https://github.com/lihang1996/vue-schema-admin.git
```

```bash
git clone https://github.com/lihang1996/vue-schema-admin-demo.git
```

先装框架的依赖，再装本项目的：

```bash
npm install --prefix vue-schema-admin
```

```bash
npm install --prefix vue-schema-admin-demo
```

本地开发要开两个终端，都在 `vue-schema-admin-demo` 目录下执行。先启动前端：

```bash
npm run dev:fe
```

再启动服务端，然后访问 `http://localhost:8080`：

```bash
npm run dev
```

生产环境先打包再启动：

```bash
npm run build
```

```bash
npm start
```

## 目录

```text
├── app
│   ├── controller, service, router    接口
│   ├── router-schema                  接口参数校验
│   ├── pages
│   │   ├── project-list               选择店铺
│   │   ├── dashboard/overview         经营概览
│   │   ├── dashboard/complex-view     订单详情、发货弹窗
│   │   └── widgets                    自己加的搜索控件和表单控件
│   └── public/static                  静态页面
├── config                             各环境配置
├── mock                               模拟数据
└── model/business
    ├── model.js                       三家店共用的菜单
    ├── project                        每家店的差异
    └── schemas                        各页面的字段配置
```

## 常见改动

**新增一家店铺**　在 `model/business/project` 下加一个文件，写上名称和首页，菜单自动继承：

```js
// model/business/project/douyin.js
module.exports = {
  name: '抖音旗舰店',
  desc: '抖音小店',
  homePage: '/overview?proj_key=douyin&key=overview',
}
```

**给页面加一个字段**　在 `model/business/schemas` 对应的文件里加一项，写 `tableOption` 就出现在列表，写 `searchOption` 就出现在搜索栏。

**只改某一家店**　在它的 `project` 文件里写同名 `key` 的菜单，只写要改的部分。例如京东的「客户管理」改叫「会员管理」：

```js
menu: [{ key: 'client', name: '会员管理' }]
```

## 数据

店铺、商品、订单和客户都是 `mock` 目录按固定规则生成的模拟数据，保存在内存里，重启服务后恢复。接入真实数据时修改 `app/service/business.js`，页面和字段配置不用动。

项目没有登录和权限功能，部署到公网前需要自行接入。

## 许可证

MIT
