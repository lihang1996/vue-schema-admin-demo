/**
 * 电商店铺的通用模型。
 * project/ 下每个店铺继承它，只需要写自己不一样的地方。
 */
module.exports = {
  name: '电商店铺',
  desc: '商品、订单与客户管理',
  menu: [
    {
      // 自己写的页面
      key: 'overview',
      name: '经营概览',
      menuType: 'module',
      moduleType: 'custom',
      customConfig: { path: '/overview' },
    },
    {
      // 下面三个按配置自动生成
      key: 'product',
      name: '商品管理',
      menuType: 'module',
      moduleType: 'schema',
      schemaConfig: require('./schemas/product'),
    },
    {
      key: 'order',
      name: '订单管理',
      menuType: 'module',
      moduleType: 'schema',
      schemaConfig: require('./schemas/order'),
    },
    {
      key: 'client',
      name: '客户管理',
      menuType: 'module',
      moduleType: 'schema',
      schemaConfig: require('./schemas/client'),
    },
  ],
}
