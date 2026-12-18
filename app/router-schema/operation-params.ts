import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'

export default defineRouteSchema({
  params: {
    type: 'object',
    required: ['operation'],
    properties: { operation: { type: 'string', minLength: 1, maxLength: 128 } },
  },
})
