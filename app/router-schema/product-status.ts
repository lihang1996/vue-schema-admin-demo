import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'

/** 启用或停用：状态只能通过这个接口改变。 */
export default defineRouteSchema({
  body: {
    type: 'object',
    required: ['status'],
    additionalProperties: false,
    properties: {
      status: { type: 'string', enum: ['active', 'inactive'] },
      version: { type: 'integer', minimum: 1 },
    },
  },
})
