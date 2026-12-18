import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'

export default defineRouteSchema({
  body: {
    type: 'object',
    required: ['workspace'],
    additionalProperties: false,
    properties: { workspace: { type: 'string', minLength: 1, maxLength: 20 } },
  },
})
