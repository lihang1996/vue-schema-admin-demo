import { defineRouteSchema } from '@lh199.123/vue-schema-admin/server'
import { OPERATION_HEADER } from '../../shared/contract.ts'
import { QUANTITY, REASON, VERSION } from '../../server/schema-parts.ts'

/**
 * 库存调整：带读到的版本、方向、数量与原因；操作标识放在 x-operation-id 请求头（框架的请求客户端会写入），
 * 服务端按它去重并保存回执。
 */
export default defineRouteSchema({
  headers: {
    type: 'object',
    required: [OPERATION_HEADER],
    properties: { [OPERATION_HEADER]: { type: 'string', minLength: 8, maxLength: 128 } },
  },
  body: {
    type: 'object',
    required: ['version', 'direction', 'quantity', 'reason'],
    additionalProperties: false,
    properties: {
      version: VERSION,
      direction: { type: 'string', enum: ['decrease', 'increase'] },
      quantity: QUANTITY,
      reason: REASON,
    },
  },
})
