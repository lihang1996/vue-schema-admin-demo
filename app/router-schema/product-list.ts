import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'
import { PRICE } from '../../server/schema-parts.ts'

/** 列表查询：未声明的参数一律拒绝；页长限定 1–100。 */
export default defineRouteSchema({
  query: {
    type: 'object',
    additionalProperties: false,
    properties: {
      page: { type: 'integer', minimum: 1, maximum: 1_000_000 },
      pageSize: { type: 'integer', minimum: 1, maximum: 100 },
      sort: { type: 'string', maxLength: 200 },
      view: { type: 'string', enum: ['main', 'stock-check'] },
      name: { type: 'string', maxLength: 60 },
      status: { type: 'string', maxLength: 60 },
      minPrice: PRICE,
      maxPrice: PRICE,
      minStock: { type: 'integer', minimum: 0 },
      maxStock: { type: 'integer', minimum: 0 },
    },
  },
})
