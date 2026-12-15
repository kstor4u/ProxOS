import { describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { csrfProtection } from './csrf.js'

function run(method: string, headers: Record<string, string> = {}) {
  const req = {
    method,
    get: (name: string) => headers[name.toLowerCase()],
  } as unknown as Request
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response
  const next = vi.fn() as NextFunction
  csrfProtection('https://proxos.example')(req, res, next)
  return { res, next }
}

describe('csrfProtection', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])('allows safe %s requests without CSRF headers', (method) => {
    const { next, res } = run(method)
    expect(next).toHaveBeenCalledOnce()
    expect(res.status).not.toHaveBeenCalled()
  })

  it('allows a mutation from the exact frontend with the custom header', () => {
    const { next, res } = run('POST', {
      origin: 'https://proxos.example',
      'x-proxos-request': '1',
      'sec-fetch-site': 'same-origin',
    })
    expect(next).toHaveBeenCalledOnce()
    expect(res.status).not.toHaveBeenCalled()
  })

  it.each([
    [{ 'x-proxos-request': '1' }],
    [{ origin: 'https://attacker.example', 'x-proxos-request': '1' }],
    [{ origin: 'https://proxos.example' }],
    [{ origin: 'https://proxos.example', 'x-proxos-request': '1', 'sec-fetch-site': 'cross-site' }],
  ])('rejects unsafe requests without all trusted browser signals', (headers) => {
    const { next, res } = run('POST', headers)
    expect(res.status).toHaveBeenCalledWith(403)
    expect(next).not.toHaveBeenCalled()
  })

  it('protects every unsafe HTTP method', () => {
    for (const method of ['PUT', 'PATCH', 'DELETE']) {
      const { next, res } = run(method)
      expect(res.status).toHaveBeenCalledWith(403)
      expect(next).not.toHaveBeenCalled()
    }
  })
})
