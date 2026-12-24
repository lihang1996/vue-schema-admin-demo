// 业务接口的地址
module.exports = (app, router) => {
  const { business } = app.controller

  // 单独的接口
  router.get('/api/shop/summary', business.summary.bind(business))
  router.get('/api/proj/overview', business.overview.bind(business))
  router.put('/api/proj/order/ship', business.ship.bind(business))

  // 这几种数据可以改，其余只能看
  const writable = ['product', 'client', 'coupon']
  // 每种数据都注册一套接口
  app.service.business.names.forEach((name) => {
    const { list, get, create, update, remove } = business.crud(name)
    router.get(`/api/proj/${name}/list`, list)
    router.get(`/api/proj/${name}`, get)
    if (!writable.includes(name)) return
    router.put(`/api/proj/${name}`, update)
    // 客户只能改，不能新增和删除
    if (name === 'client') return
    router.post(`/api/proj/${name}`, create)
    router.delete(`/api/proj/${name}`, remove)
  })
}
