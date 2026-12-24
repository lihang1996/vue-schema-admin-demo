// 京东店：多一组「店铺设置」
module.exports = {
  name: '京东旗舰店',
  desc: '京东 POP 店，京东物流发货',
  homePage: '/overview?proj_key=jd&key=overview',
  menu: [
    {
      key: 'shop-setting',
      name: '店铺设置',
      menuType: 'group',
      subMenu: [
        {
          // 资质列表
          key: 'license',
          name: '店铺资质',
          menuType: 'module',
          moduleType: 'schema',
          schemaConfig: require('../schemas/license'),
        },
        {
          // 嵌入的网页
          key: 'rules',
          name: '发货与售后规范',
          menuType: 'module',
          moduleType: 'iframe',
          iframeConfig: { path: '/static/rules.html' },
        },
      ],
    },
  ],
}
