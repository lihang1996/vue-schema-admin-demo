import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'

export default defineRouteSchema({
  query: {
    type: 'object',
    properties: {
      view: { type: 'string', enum: ['main', 'stock-check'], default: 'main' },
      page: { type: 'integer', minimum: 1, default: 1 },
      pageSize: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      name: { type: 'string', maxLength: 60 },
      status: { type: 'array', items: { type: 'string', enum: ['active', 'inactive', 'draft'] } },
      priceFrom: { type: 'integer', minimum: 0 },
      priceTo: { type: 'integer', minimum: 0 },
      sort: { type: 'array', items: { type: 'string', pattern: '^(id|name|price|stock|updatedAt):(asc|desc)$' } },
    },
  },
})
