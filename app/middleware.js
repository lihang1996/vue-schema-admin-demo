// 业务全局中间件：打开框架自带的签名校验与参数校验
module.exports = (app) => {
  app.use(app.middlewares.apiSignVerify)
  app.use(app.middlewares.apiParamsVerify)
}
