// 业务数据的读写，现在读的是 mock 里的假数据
const { Service } = require('@lh199.123/elpis')
const { database, formatDate, formatTime } = require('../../mock')

// 某一列求和，保留两位小数
const sum = (rows, key) => Math.round(rows.reduce((total, row) => total + row[key], 0) * 100) / 100
// 今天的日期
const today = () => formatDate(Date.now())

// 活动按有效期实时算状态，不单独存
const periodStatus = ({ valid_period: [from, to] }) => (today() < from ? 'waiting' : today() > to ? 'ended' : 'running')
const withPeriod = (row) => ({ ...row, start_date: row.valid_period[0], end_date: row.valid_period[1], status: periodStatus(row) })

// 可售库存撑不过 7 天销量算预警
const isShort = (row) => row.status === 'on' && row.stock < (row.sales / 30) * 7

/**
 * 每种数据怎么查：
 * id 主键；like 模糊匹配；equal 精确匹配；time 按日期区间；view 返回前补充计算字段；create 新增时的默认值
 */
const RESOURCES = {
  product: {
    id: 'product_id', like: ['product_id', 'product_name'], equal: ['category', 'status'],
    view: (row) => ({ ...row, stock_status: row.stock === 0 ? 'empty' : isShort(row) ? 'short' : 'normal' }),
    create: () => ({ product_id: String(10090000 + (Date.now() % 100000)), sales: 0, update_time: formatTime(Date.now()) }),
    update: () => ({ update_time: formatTime(Date.now()) }),
  },
  order: { id: 'order_id', like: ['order_id', 'product_name', 'nickname'], equal: ['status'], time: 'create_time' },
  client: { id: 'client_id', like: ['nickname'], equal: ['level'], time: 'last_order_time' },
  coupon: {
    id: 'coupon_id', like: ['coupon_name'], equal: ['type', 'status'],
    view: (row) => ({ ...withPeriod(row), benefit: `满 ${row.threshold} 元${row.type === 'amount' ? `减 ${row.reduce} 元` : `打 ${row.discount} 折`}` }),
    create: () => ({ coupon_id: `CP${Date.now() % 1000000}`, received: 0, used: 0 }),
  },
  flash_sale: { id: 'flash_id', like: ['product_name'], equal: ['status'], view: withPeriod },
  license: {
    id: 'license_id',
    view: (row) => {
      const days = Math.ceil((new Date(row.expire_date) - Date.now()) / 86400000)
      return { ...row, status: days < 0 ? 'expired' : days <= 30 ? 'expiring' : 'valid' }
    },
  },
}

module.exports = (app) => {
  const BaseService = Service.Bass(app)
  return class BusinessService extends BaseService {
    names = Object.keys(RESOURCES)

    // 取某个店铺的数据，店铺以 model/business/project 下的配置为准
    shop(shopKey) {
      if (!app.service.project.get(shopKey)) throw new Error(`店铺 ${shopKey} 不存在`)
      return database(shopKey)
    }

    // 列表：先筛选，再分页
    list(shopKey, name, query) {
      const { like = [], equal = [], time, view = (row) => row } = RESOURCES[name]
      const { page = 1, size = 20, only_short: onlyShort } = query
      const from = query[`${time}_start`]
      const to = query[`${time}_end`]
      const rows = this.shop(shopKey)[name].map(view).filter((row) =>
        like.every((key) => !query[key] || row[key].includes(query[key].trim())) &&
        equal.every((key) => !query[key] || row[key] === query[key]) &&
        (!from || row[time].slice(0, 10) >= from) &&
        (!to || row[time].slice(0, 10) <= to) &&
        (onlyShort !== '1' || isShort(row)))
      return { data: rows.slice((page - 1) * size, page * size), total: rows.length }
    }

    // 按主键找一条
    find(shopKey, name, values) {
      const { id } = RESOURCES[name]
      return this.shop(shopKey)[name].find((row) => row[id] === values[id])
    }

    // 取一条，并补上计算字段
    get(shopKey, name, query) {
      const row = this.find(shopKey, name, query)
      return row && (RESOURCES[name].view?.(row) ?? row)
    }

    // 新增，放到最前面
    create(shopKey, name, values) {
      const row = { ...values, ...RESOURCES[name].create() }
      this.shop(shopKey)[name].unshift(row)
      return row
    }

    // 修改
    update(shopKey, name, values) {
      const row = this.find(shopKey, name, values)
      return row && Object.assign(row, values, RESOURCES[name].update?.())
    }

    // 删除
    remove(shopKey, name, values) {
      const rows = this.shop(shopKey)[name]
      const row = this.find(shopKey, name, values)
      if (row) rows.splice(rows.indexOf(row), 1)
      return row
    }

    // 发货：只有待发货的订单可以操作
    ship(shopKey, { order_id: orderId, carrier, tracking_no: trackingNo }) {
      const order = this.find(shopKey, 'order', { order_id: orderId })
      if (order?.status !== 'paid') return null
      return Object.assign(order, { status: 'shipped', carrier, tracking_no: trackingNo, ship_time: formatTime(Date.now()) })
    }

    // 经营概览
    overview(shopKey) {
      const { order, product } = this.shop(shopKey)
      const paid = order.filter((row) => row.pay_time)
      // 截至昨天的完整 30 天，当天还没过完，不参与统计
      const trend = Array.from({ length: 30 }, (_, i) => {
        const time = new Date()
        time.setDate(time.getDate() - (30 - i))
        const date = formatDate(time)
        return { date, rows: paid.filter((row) => row.create_time.startsWith(date)) }
      }).map(({ date, rows }) => ({ date, amount: sum(rows, 'pay_amount'), count: rows.length, buyers: new Set(rows.map((row) => row.client_id)).size }))
      // 某个状态有多少订单
      const count = (status) => order.filter((row) => row.status === status).length

      return {
        yesterday: trend[29],
        before: trend[28],
        trend,
        todo: { paid: count('paid'), unpaid: count('unpaid'), short: product.filter(isShort).length },
        rank: product.filter((row) => row.sales > 0).sort((a, b) => b.sales * b.price - a.sales * a.price).slice(0, 8)
          .map((row) => ({ product_id: row.product_id, product_name: row.product_name, sales: row.sales, amount: Math.round(row.sales * row.price * 100) / 100 })),
        recent: order.slice(0, 8),
      }
    }

    // 各店铺昨天的概况，用在选择店铺的页面
    summary() {
      return Object.fromEntries(app.service.project.getList({}).map(({ key }) => {
        const { yesterday: { amount, count }, todo } = this.overview(key)
        return [key, { amount, count, paid: todo.paid, short: todo.short }]
      }))
    }
  }
}
