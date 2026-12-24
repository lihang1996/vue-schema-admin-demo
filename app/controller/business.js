// 业务接口：收到请求，调用 service，返回结果
const { Controller } = require('@lh199.123/elpis')

module.exports = (app) => {
  const BaseController = Controller.Bass(app)
  return class BusinessController extends BaseController {
    // 各种数据的增删改查接口形式相同，按名称生成
    crud(name) {
      const { business } = app.service
      // 查到了就返回数据，查不到就提示
      const reply = (ctx, data) => (data ? this.success(ctx, data) : this.fail(ctx, '数据不存在或已被删除', 50000))
      return {
        // 列表，带总数
        list: (ctx) => {
          const { data, total } = business.list(ctx.projKey, name, ctx.request.query)
          this.success(ctx, data, { total })
        },
        // 一条
        get: (ctx) => reply(ctx, business.get(ctx.projKey, name, ctx.request.query)),
        // 新增
        create: (ctx) => reply(ctx, business.create(ctx.projKey, name, ctx.request.body)),
        // 修改
        update: (ctx) => reply(ctx, business.update(ctx.projKey, name, ctx.request.body)),
        // 删除
        remove: (ctx) => reply(ctx, business.remove(ctx.projKey, name, ctx.request.body)),
      }
    }

    // 发货
    ship(ctx) {
      const order = app.service.business.ship(ctx.projKey, ctx.request.body)
      if (order) this.success(ctx, order)
      else this.fail(ctx, '订单状态已变化，请刷新后重试', 50000)
    }

    // 经营概览
    overview(ctx) {
      this.success(ctx, app.service.business.overview(ctx.projKey))
    }

    // 每家店的简况，选择店铺页用
    summary(ctx) {
      this.success(ctx, app.service.business.summary())
    }
  }
}
