// 启动后端服务
const { serverStart } = require('@lh199.123/elpis')

serverStart({
  name: '多店铺运营后台',
  homePage: '/view/project-list',
})
