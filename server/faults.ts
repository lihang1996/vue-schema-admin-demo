import type { FastifyInstance } from 'fastify'

/**
 * 故障注入（只在演示与验收时用）：库存调整落库之后切断连接，不返回响应。
 * 用来复现「提交已成功，但客户端没收到回复」——框架会把它标记为结果未知，业务代码再按操作标识核实。
 */
export interface DropResponseFault {
  /** 还要丢弃几次响应。 */
  remaining: number
  /** 已丢弃响应的操作标识，按顺序。 */
  dropped: string[]
}

export interface DemoFaults {
  readonly dropResponse: number
}

/** 解析环境变量 VSA_DEMO_FAULTS，只认 `drop-response:<次数>` 这一种写法；写错时报错而不是悄悄忽略。 */
export function parseFaults(value: string | undefined): DemoFaults | null {
  if (value === undefined || value === '') return null
  const match = /^drop-response:(\d{1,3})$/.exec(value)
  if (!match) throw new Error(`VSA_DEMO_FAULTS 只支持 drop-response:<次数>，当前为 "${value}"`)
  return { dropResponse: Number(match[1]) }
}

/**
 * 在 Fastify 实例上挂 onSend 钩子：调整接口已提交成功（2xx）时，不发送响应，直接切断连接。
 * 没有提交成功的响应（409、422 等）照常返回，次数也不消耗。
 */
export function armDropResponse(instance: FastifyInstance, fault: DropResponseFault): void {
  instance.addHook('onSend', async (request, reply, payload) => {
    if (fault.remaining <= 0 || request.method !== 'POST' || !request.url.endsWith('/adjustments')) return payload
    if (reply.statusCode < 200 || reply.statusCode >= 300) return payload
    fault.remaining -= 1
    fault.dropped.push(String(request.headers['x-operation-id'] ?? ''))
    reply.hijack()
    reply.raw.destroy()
    return payload
  })
}
