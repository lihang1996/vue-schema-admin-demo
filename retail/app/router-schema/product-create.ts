import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'

export default defineRouteSchema({
  body: {
    type: 'object',
    required: ['name', 'price'],
    properties: {
      name: { type: 'string', minLength: 1, maxLength: 60 },
      category: { type: ['string', 'null'], maxLength: 20 },
      price: { type: 'integer', minimum: 0 },
    },
  },
})
