import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'

/** 低库存计数：门槛必填。view 只是记录请求来自哪个视图，计数条件与它无关。 */
export default defineRouteSchema({
  query: {
    type: 'object',
    required: ['threshold'],
    additionalProperties: false,
    properties: {
      threshold: { type: 'integer', minimum: 0, maximum: 1_000_000 },
      view: { type: 'string', enum: ['main', 'stock-check'] },
    },
  },
})
