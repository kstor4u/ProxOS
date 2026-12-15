import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NextFunction, Request, Response } from 'express'
import { User } from '../models/User.js'
import { requireAdmin } from './require-admin.js'

vi.mock('../models/User.js', () => ({
  User: { findById: vi.fn() },
}))

function harness(userId?: string) {
  const req = { session: { userId } } as unknown as Request
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response
  const next = vi.fn() as NextFunction
  return { req, res, next }
}

function mockRole(role: 'admin' | 'user' | null) {
  vi.mocked(User.findById).mockReturnValue({
    select: vi.fn().mockReturnValue({
      exec: vi.fn().mockResolvedValue(role ? { role } : null),
    }),
  } as never)
}

describe('requireAdmin', () => {
  beforeEach(() => vi.clearAllMocks())

  it('rejects requests without a session', async () => {
    const h = harness()
    await requireAdmin(h.req, h.res, h.next)
    expect(h.res.status).toHaveBeenCalledWith(401)
    expect(h.next).not.toHaveBeenCalled()
  })

  it('rejects a deleted or invalid account', async () => {
    mockRole(null)
    const h = harness('missing-user')
    await requireAdmin(h.req, h.res, h.next)
    await vi.waitFor(() => expect(h.res.status).toHaveBeenCalledWith(401))
    expect(h.next).not.toHaveBeenCalled()
  })

  it('rejects regular users', async () => {
    mockRole('user')
    const h = harness('user-1')
    await requireAdmin(h.req, h.res, h.next)
    await vi.waitFor(() => expect(h.res.status).toHaveBeenCalledWith(403))
    expect(h.next).not.toHaveBeenCalled()
  })

  it('allows administrators', async () => {
    mockRole('admin')
    const h = harness('admin-1')
    await requireAdmin(h.req, h.res, h.next)
    await vi.waitFor(() => expect(h.next).toHaveBeenCalledOnce())
  })
})
