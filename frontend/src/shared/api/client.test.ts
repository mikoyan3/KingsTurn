import { http, HttpResponse } from 'msw/http'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { getJson } from './client.ts'
import { zHealthResponse } from './contract.ts'
import { server } from '@/test/server.ts'

describe('reading an answer', () => {
  it('says in our own words that the API cannot be reached, and keeps the cause', async () => {
    server.use(http.get('/api/health', () => HttpResponse.error()))

    const failure = getJson('/api/health', zHealthResponse)

    await expect(failure).rejects.toThrow(/^The connection to the API failed\.$/)
    await expect(failure).rejects.toHaveProperty('cause', expect.any(TypeError))
  })

  it('leaves a cancelled request as it was, which is no lost connection', async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(getJson('/api/health', zHealthResponse, controller.signal)).rejects.toHaveProperty(
      'name',
      'AbortError',
    )
  })

  it('says the same when the connection drops during the answer, not that the contract broke', async () => {
    server.use(http.get('/api/health', () => HttpResponse.json({})))
    // What reading a body rejects with once the connection is lost. MSW cannot drop one after the
    // headers: an erroring body fails the whole `fetch`.
    const dropped = new TypeError('network error')
    const read = vi.spyOn(Response.prototype, 'json').mockRejectedValue(dropped)
    onTestFinished(() => {
      read.mockRestore()
    })

    await expect(getJson('/api/health', zHealthResponse)).rejects.toMatchObject({
      message: 'The connection to the API failed.',
      cause: dropped,
    })
  })

  it('says the response breaks the contract when its body is not JSON', async () => {
    server.use(http.get('/api/health', () => HttpResponse.text('<html></html>')))

    await expect(getJson('/api/health', zHealthResponse)).rejects.toThrow('breaks the API contract')
  })
})
