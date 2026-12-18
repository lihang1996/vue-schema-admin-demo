import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'
import { NAME, PRICE, VERSION } from '../../server/schema-parts.ts'

/**
 * 局部更新：必须带版本，并且至少改一个字段。这里没有 stock——库存只能通过调整库存动作改变，
 * 直接提交 stock 会被当作不允许的字段拒绝。
 */
export default defineRouteSchema({
  body: {
    type: 'object',
    required: ['version'],
    additionalProperties: false,
    minProperties: 2,
    properties: {
      version: VERSION,
      name: NAME,
      category: { type: ['string', 'null'], maxLength: 40 },
      price: PRICE,
    },
  },
})
