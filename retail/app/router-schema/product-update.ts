import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'

/** 库存不在可改字段里：库存只能通过调整接口变化，并留下流水。 */
export default defineRouteSchema({
  params: { type: 'object', required: ['id'], properties: { id: { type: 'string', pattern: '^P-[0-9]{4,}$' } } },
  body: {
    type: 'object',
    required: ['version', 'patch'],
    properties: {
      version: { type: 'string', pattern: '^[0-9]+$' },
      patch: {
        type: 'object',
        minProperties: 1,
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 60 },
          category: { type: ['string', 'null'], maxLength: 20 },
          price: { type: 'integer', minimum: 0 },
        },
      },
    },
  },
})
