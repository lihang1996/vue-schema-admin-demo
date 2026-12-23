import { describe, expect, it } from 'vitest'
import { parseFaults } from '../../server/faults.ts'

describe('故障注入开关（VSA_DEMO_FAULTS）', () => {
  it('只认 drop-response:<次数>；写错时报错而不是悄悄忽略', () => {
    expect(parseFaults(undefined)).toBeNull()
    expect(parseFaults('')).toBeNull()
    expect(parseFaults('drop-response:1')).toEqual({ dropResponse: 1 })
    expect(() => parseFaults('drop-response')).toThrow('只支持 drop-response')
  })

  it('生产环境拒绝开启故障注入；没有要求注入时不受环境影响', () => {
    expect(() => parseFaults('drop-response:1', 'production')).toThrow('不能开启故障注入')
    expect(parseFaults('drop-response:1', 'local')).toEqual({ dropResponse: 1 })
    expect(parseFaults(undefined, 'production')).toBeNull()
  })
})
