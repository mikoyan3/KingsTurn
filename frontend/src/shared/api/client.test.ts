import { http, HttpResponse } from 'msw/http'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { getJson } from './client.ts'
import { zHealthResponse } from './contract.ts'
import { server } from '@/test/server.ts'

describe('reading an answer', () => {
  it('fails as the connection did when it drops, not as a broken contract', async () => {
    server.use(http.get('/api/health', () => HttpResponse.json({})))
    // What reading a body rejects with once the connection is lost. MSW cannot drop one after the
    // headers: an erroring body fails the whole `fetch`.
    const dropped = new TypeError('network error')
    const read = vi.spyOn(Response.prototype, 'json').mockRejectedValue(dropped)
    onTestFinished(() => {
      read.mockRestore()
    })

    await expect(getJson('/api/health', zHealthResponse)).rejects.toBe(dropped)
  })

  it('says the response breaks the contract when its body is not JSON', async () => {
    server.use(http.get('/api/health', () => HttpResponse.text('<html></html>')))

    await expect(getJson('/api/health', zHealthResponse)).rejects.toThrow('breaks the API contract')
  })
})
