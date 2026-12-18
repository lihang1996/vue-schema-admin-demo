import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'
import { NAME, PRICE } from '../../server/schema-parts.ts'

/** 新建：名称与售价必填；库存是初始值，不填为 0；状态不在这里，新建的商品一律是草稿。 */
export default defineRouteSchema({
  body: {
    type: 'object',
    required: ['name', 'price'],
    additionalProperties: false,
    properties: {
      name: NAME,
      category: { type: ['string', 'null'], maxLength: 40 },
      price: PRICE,
      stock: { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER },
    },
  },
})
