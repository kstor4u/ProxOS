import { describe, expect, it, vi } from 'vitest'
import { handleAgentRequest } from './server.js'

function responseHarness() {
  const response = {
    statusCode: 0,
    headers: {} as Record<string, string>,
    body: '',
    setHeader(name: string, value: string) { this.headers[name] = value },
    end(value = '') { this.body = value },
  }
  return response
}

describe('host agent read-only protocol', () => {
  it('serves only the versioned status endpoint', async () => {
    const status = { apiVersion: 1 as const, available: false, partial: false, reason: 'unsupported-platform' as const, observedAt: '2026-01-01T00:00:00.000Z', interfaces: [] }
    const reader = { readStatus: vi.fn(async () => status) }
    const response = responseHarness()

    handleAgentRequest({ method: 'GET', url: '/v1/status' }, response, reader)
    await vi.waitFor(() => expect(response.statusCode).toBe(200))

    expect(JSON.parse(response.body)).toEqual(status)
    expect(response.headers['Cache-Control']).toBe('no-store')
    expect(reader.readStatus).toHaveBeenCalledOnce()
  })

  it.each([
    ['POST', '/v1/status', 405],
    ['GET', '/v1/status?raw=1', 404],
    ['GET', '/v1/unknown', 404],
  ])('rejects unsupported request %s %s', (method, url, expectedStatus) => {
    const reader = { readStatus: vi.fn() }
    const response = responseHarness()
    handleAgentRequest({ method, url }, response, reader)

    expect(response.statusCode).toBe(expectedStatus)
    expect(reader.readStatus).not.toHaveBeenCalled()
    expect(JSON.parse(response.body)).toEqual({ error: 'Endpoint indisponible.' })
  })

  it('does not expose provider errors', async () => {
    const reader = { readStatus: vi.fn(async () => { throw new Error('private dbus detail') }) }
    const response = responseHarness()
    handleAgentRequest({ method: 'GET', url: '/v1/status' }, response, reader)

    await vi.waitFor(() => expect(response.statusCode).toBe(503))
    expect(response.body).not.toContain('private dbus detail')
  })

  it('rejects request bodies before querying NetworkManager', () => {
    const reader = { readStatus: vi.fn() }
    const response = responseHarness()
    handleAgentRequest({ method: 'GET', url: '/v1/status', headers: { 'content-length': '10' } }, response, reader)

    expect(response.statusCode).toBe(400)
    expect(reader.readStatus).not.toHaveBeenCalled()
  })
})
