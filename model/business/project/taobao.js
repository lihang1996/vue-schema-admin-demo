// 淘宝店：多一个带侧边栏的「营销活动」
module.exports = {
  name: '淘宝旗舰店',
  desc: '淘宝店，日常参加平台营销活动',
  homePage: '/overview?proj_key=taobao&key=overview',
  menu: [
    {
      key: 'marketing',
      name: '营销活动',
      menuType: 'module',
      moduleType: 'sider',
      siderConfig: {
        menu: [
          {
            // 优惠券列表
            key: 'coupon',
            name: '优惠券',
            menuType: 'module',
            moduleType: 'schema',
            schemaConfig: require('../schemas/coupon'),
          },
          {
            // 限时购列表
            key: 'flash-sale',
            name: '限时购',
            menuType: 'module',
            moduleType: 'schema',
            schemaConfig: require('../schemas/flash-sale'),
          },
        ],
      },
    },
  ],
}
