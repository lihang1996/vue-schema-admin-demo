import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'

export default defineRouteSchema({
  params: { type: 'object', required: ['id'], properties: { id: { type: 'string', pattern: '^P-[0-9]{4,}$' } } },
  body: {
    type: 'object',
    required: ['delta', 'reason', 'version'],
    properties: {
      delta: { type: 'integer', minimum: -100000, maximum: 100000, not: { const: 0 } },
      reason: { type: 'string', minLength: 2, maxLength: 60 },
      version: { type: 'string', pattern: '^[0-9]+$' },
    },
  },
})
