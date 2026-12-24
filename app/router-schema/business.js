// 接口参数校验，不符合时框架直接返回错误，不会进到 controller
// 商品的字段
const product = {
  product_name: { type: 'string', minLength: 2, maxLength: 60 },
  category: { type: 'string' },
  price: { type: 'number', minimum: 0.01 },
  stock: { type: 'integer', minimum: 0 },
  status: { enum: ['on', 'off'] },
}

module.exports = {
  '/api/proj/product': {
    post: { body: { type: 'object', properties: product, required: ['product_name', 'category', 'price', 'stock'] } },
    put: { body: { type: 'object', properties: { product_id: { type: 'string' }, ...product }, required: ['product_id'] } },
    delete: { body: { type: 'object', properties: { product_id: { type: 'string' } }, required: ['product_id'] } },
  },
  // 优惠券，满减要填减免金额，折扣要填打几折
  '/api/proj/coupon': {
    post: {
      body: {
        type: 'object',
        required: ['coupon_name', 'type', 'threshold', 'total', 'valid_period'],
        if: { properties: { type: { const: 'amount' } } },
        then: { required: ['reduce'] },
        else: { required: ['discount'] },
      },
    },
  },
  // 发货，运单号是 8～20 位字母或数字
  '/api/proj/order/ship': {
    put: {
      body: {
        type: 'object',
        properties: {
          order_id: { type: 'string' },
          carrier: { type: 'string', minLength: 1 },
          tracking_no: { type: 'string', pattern: '^[A-Za-z0-9]{8,20}$' },
        },
        required: ['order_id', 'carrier', 'tracking_no'],
      },
    },
  },
}
