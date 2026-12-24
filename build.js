// 处理前端代码
const { frontendBuild } = require('@lh199.123/elpis')

// local：启动前端开发服务；prod：打包到 app/public/dist
frontendBuild(process.argv[2] || 'local')
