/**
 * 模拟数据库：数据放在内存里，重启后恢复。
 * 接入真实项目时，把 app/service 里的读写换成数据库或后端接口即可，页面和模型不用改。
 */
const { PRODUCTS, REGIONS, SHOPS, DEFAULT_SHOP, CARRIERS } = require('./catalog')

const MINUTE = 60000
const DAY = 1440 * MINUTE
// 数字补零：3 => 03
const pad = (value, length = 2) => String(value).padStart(length, '0')
const formatDate = (time) => { const d = new Date(time); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
const formatTime = (time) => { const d = new Date(time); return `${formatDate(time)} ${pad(d.getHours())}:${pad(d.getMinutes())}` }
// 金额保留两位小数
const money = (value) => Math.round(value * 100) / 100

// 固定种子的随机数：每次启动得到的数据一致
const createRandom = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

// 生成一家店的全部数据
function createShop(shopKey) {
  const { daily, price: priceRate, seed } = SHOPS[shopKey] ?? DEFAULT_SHOP
  const random = createRandom(seed)
  // 范围内随机取一个整数
  const between = (min, max) => min + Math.floor(random() * (max - min + 1))
  // 随机取一个
  const pick = (list) => list[Math.floor(random() * list.length)]
  // 按热度随机取一个，热度高的更容易取到
  const pickByWeight = (list, weight) => {
    let rest = random() * list.reduce((sum, item) => sum + weight(item), 0)
    return list.find((item) => (rest -= weight(item)) <= 0) ?? list[0]
  }
  const now = Date.now()
  const today = new Date(new Date(now).toDateString()).getTime()

  // 商品
  const products = PRODUCTS.map(([product_name, category, price, heat], i) => ({
    product_id: `${10020000 + seed + i * 17}`,
    product_name, category, heat,
    price: Math.max(9.9, Math.floor(price * priceRate) + 0.9),
    stock: 0,
    sales: 0,
    status: [5, 20].includes(i) ? 'off' : 'on',
    update_time: formatTime(today - between(1, 60) * DAY + between(540, 1080) * MINUTE),
  }))
  // 在售的商品
  const onSale = products.filter((item) => item.status === 'on')

  // 昵称的首字和尾字
  const heads = [...'小大阿一天木青云南北星月林安乐可知夏秋山Lmjx']
  const tails = [...'鱼子猫暖阳树风儿妈宝果糖海叶88Yan7']
  // 客户，前面的更爱下单
  const clients = Array.from({ length: Math.round(daily * 9) }, (_, i) => ({
    client_id: `U${seed}${pad(i + 1, 5)}`,
    nickname: `${pick(heads)}***${pick(tails)}`,
    phone: `1${pick(['35', '36', '38', '39', '50', '58', '77', '86', '88', '99'])}****${pad(between(0, 9999), 4)}`,
    region: pickByWeight(REGIONS, (item) => item[1])[0],
    weight: 1 / (1 + (i % 40)),
    level: 'normal', order_count: 0, total_amount: 0, last_order_time: '', remark: '',
  }))
  // 下单越多的客户越容易再次下单；提前算好累计权重，避免每单都遍历求和
  const weights = []
  clients.reduce((sum, item, i) => (weights[i] = sum + item.weight), 0)
  const pickClient = () => { const target = random() * weights[weights.length - 1]; return clients[weights.findIndex((value) => value >= target)] }

  // 订单，生成近 32 天的
  const orders = []
  for (let ago = 31; ago >= 0; ago -= 1) {
    const day = today - ago * DAY
    const weekend = [0, 6].includes(new Date(day).getDay()) ? 1.25 : 1
    const count = Math.round(daily * weekend * (0.82 + random() * 0.36) * (1 + (31 - ago) * 0.006))
    // 下单集中在白天和晚上
    const times = Array.from({ length: count }, () => day + Math.floor((random() < 0.62 ? 600 + random() * 780 : 420 + random() * 1000) * MINUTE))
      .map((time) => Math.min(time, day + DAY - MINUTE)).filter((time) => time < now).sort((a, b) => a - b)

    times.forEach((time, i) => {
      const client = pickClient()
      const items = [...new Set(Array.from({ length: pickByWeight([1, 2, 3], (n) => [70, 23, 7][n - 1]) }, () => pickByWeight(onSale, (item) => item.heat)))]
        .map(({ product_id, product_name, price }) => ({ product_id, product_name, price, quantity: random() < 0.82 ? 1 : 2 }))
      // 满 99 减 10，满 59 有机会减 5
      const total = money(items.reduce((sum, item) => sum + item.price * item.quantity, 0))
      const discount = total >= 99 ? 10 : total >= 59 && random() < 0.4 ? 5 : 0
      const age = (now - time) / DAY

      // 下单越久，越可能已经完成
      let status = 'done'
      if (random() < 0.05) status = 'closed'
      else if (age < 0.2 && random() < 0.15) status = 'unpaid'
      else if (age < 0.7) status = random() < 0.3 ? 'shipped' : 'paid'
      else if (age < 1.6) status = random() < 0.12 ? 'paid' : 'shipped'
      else if (age < 6) status = random() < 0.75 ? 'shipped' : 'done'
      else if (age < 9) status = random() < 0.2 ? 'shipped' : 'done'

      const shippedAt = time + between(180, 1300) * MINUTE
      const sent = ['shipped', 'done'].includes(status)
      const order = {
        order_id: `${formatDate(time).replace(/-/g, '')}${pad(i + 1, 4)}${pad(between(0, 999999), 6)}`,
        status, items, total_amount: total, discount,
        pay_amount: money(total - discount),
        quantity: items.reduce((sum, item) => sum + item.quantity, 0),
        product_name: items[0].product_name + (items.length > 1 ? ` 等 ${items.length} 件商品` : ''),
        client_id: client.client_id, nickname: client.nickname, phone: client.phone, region: client.region,
        carrier: sent ? pick(shopKey === 'jd' ? ['京东物流'] : CARRIERS.slice(0, 4)) : '',
        tracking_no: sent ? `${shopKey === 'jd' ? 'JD' : pick(['73', '75', '78', 'YT8', 'SF1'])}${pad(between(0, 99999999), 8)}${pad(between(0, 9999), 4)}` : '',
        create_time: formatTime(time),
        pay_time: ['unpaid', 'closed'].includes(status) ? '' : formatTime(time + between(1, 12) * MINUTE),
        ship_time: sent ? formatTime(Math.min(shippedAt, now - 5 * MINUTE)) : '',
        done_time: status === 'done' ? formatTime(Math.min(shippedAt + between(2, 6) * DAY, now - 5 * MINUTE)) : '',
        remark: random() < 0.04 ? pick(['放门口即可', '尽量发顺丰', '周末送货', '麻烦包装严实一点']) : '',
      }
      orders.push(order)

      // 付了款的才算进客户消费和商品销量
      if (!['unpaid', 'closed'].includes(status)) {
        client.order_count += 1
        client.total_amount = money(client.total_amount + order.pay_amount)
        client.last_order_time = order.create_time
        items.forEach((item) => { products.find((product) => product.product_id === item.product_id).sales += item.quantity })
      }
    })
  }
  orders.reverse()

  // 库存按近 30 天销量估算，个别商品接近断货
  products.forEach((product, i) => {
    product.stock = i % 9 === 4 ? Math.round(product.sales * 0.12) : Math.round(product.sales * (0.9 + random() * 1.6)) + between(20, 90)
    delete product.heat
  })
  // 只留买过东西的客户，按消费金额定等级
  const buyers = clients.filter((client) => client.order_count > 0).sort((a, b) => (a.last_order_time < b.last_order_time ? 1 : -1))
  buyers.forEach((client) => {
    client.level = client.total_amount >= 500 ? 'gold' : client.total_amount >= 200 ? 'silver' : 'normal'
    delete client.weight
  })

  // 距今天几天的日期，负数是过去
  const day = (offset) => formatDate(today + offset * DAY)
  // value 是减多少元或者打几折，看类型
  const coupon = (id, coupon_name, type, threshold, value, total, received, used, from, to) => ({
    coupon_id: `CP${id}`, coupon_name, type, threshold, [type === 'amount' ? 'reduce' : 'discount']: value, total, received, used, valid_period: [day(from), day(to)],
  })
  // 优惠券
  const coupons = [
    coupon(2612, '元旦囤货满减券', 'amount', 129, 20, 3000, 0, 0, 5, 12),
    coupon(2611, '纸品专区满减券', 'amount', 79, 8, 5000, 2864, 1207, -9, 6),
    coupon(2610, '新客首单券', 'amount', 39, 6, 10000, 6318, 3925, -40, 50),
    coupon(2609, '会员日 9 折券', 'discount', 59, 9, 2000, 1533, 640, -3, 4),
    coupon(2608, '双 12 店铺满减券', 'amount', 199, 30, 8000, 8000, 4712, -16, -9),
    coupon(2607, '老客回购券', 'amount', 69, 10, 3000, 2210, 986, -45, -15),
    coupon(2606, '衣物清洁 85 折券', 'discount', 99, 8.5, 1500, 1500, 733, -60, -30),
  ]
  // 限时购
  const flashSales = [3, 23, 7, 11, 18, 27, 0, 15].map((index, i) => {
    const { product_id, product_name, price } = products[index]
    const limit = [500, 1200, 800, 600, 300, 500, 1000, 400][i]
    const [from, to] = [[2, 3], [1, 2], [0, 1], [0, 0], [-2, -1], [-5, -4], [-12, -11], [-12, -11]][i]
    return {
      flash_id: `FS${1208 - i}`, product_id, product_name, price,
      flash_price: Math.floor(price * 0.78) + 0.9,
      limit, sold: from > 0 ? 0 : to < 0 ? Math.round(limit * (0.62 + random() * 0.38)) : Math.round(limit * 0.41),
      valid_period: [day(from), day(to)],
    }
  })
  // 店铺资质
  const licenses = [
    ['营业执照', '9133****4K7X', '市场监督管理局', 3200],
    ['商标注册证', '第 5823****号', '国家知识产权局', 2410],
    ['品牌授权书', 'JY-2026-0118', '品牌方', 25],
    ['消毒产品卫生许可证', '卫消证字（2023）****号', '卫生健康委员会', 610],
    ['第三方质检报告（洗护类）', 'QT2512****06', '质量检测中心', 142],
    ['第三方质检报告（纸品类）', 'QT2411****31', '质量检测中心', -18],
  ].map(([license_name, license_no, issuer, days], i) => ({ license_id: `L${i + 1}`, license_name, license_no, issuer, expire_date: day(days) }))

  return { product: products, order: orders, client: buyers, coupon: coupons, flash_sale: flashSales, license: licenses }
}

// 每家店只生成一次
const cache = {}
module.exports = {
  formatDate,
  formatTime,
  database(shopKey) {
    cache[shopKey] ??= createShop(shopKey)
    return cache[shopKey]
  },
}
