import { describe, expect, it } from 'vitest'
import { api, ApiError } from '@/lib/api'

const M = '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr'
const ok = (body: unknown, status = 200) =>
  ({ ok: status < 400, status, json: async () => body }) as unknown as Response

describe('server fallback', () => {
  it('tries the next server name when one cannot be reached', async () => {
    const seen: string[] = []
    const f = (async (url: string) => {
      seen.push(new URL(url).host)
      if (url.includes('duckdns')) throw new TypeError('Network request failed')
      return ok({ tokens: [], context: null, market_error: null, attribution: 'x' })
    }) as unknown as typeof fetch
    const res = await api.tokens([M], f)
    expect(res.attribution).toBe('x')
    expect(seen).toEqual(['launchalerts.duckdns.org', '5.222.6.238.sslip.io'])
  })

  it('does not retry on an HTTP error from the server', async () => {
    let calls = 0
    const f = (async () => {
      calls++
      return ok({ detail: 'bad' }, 400)
    }) as unknown as typeof fetch
    await expect(api.tokens([M], f)).rejects.toBeInstanceOf(ApiError)
    expect(calls).toBe(1)
  })
})

describe('server unreachable', () => {
  it('tries every server name twice, then explains', async () => {
    let calls = 0
    const f = (async () => {
      calls++
      throw new TypeError('Unable to resolve host')
    }) as unknown as typeof fetch
    await expect(api.tokens([M], f)).rejects.toThrow(/Could not reach the server.*Unable to resolve host/)
    expect(calls).toBe(4)
  })
})
