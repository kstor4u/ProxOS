import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Request } from 'express'
import { AuditLog } from '../../models/AuditLog.js'
import { User } from '../../models/User.js'
import { recordAuditEvent } from './record.js'

vi.mock('../../models/AuditLog.js', () => ({ AuditLog: { create: vi.fn() } }))
vi.mock('../../models/User.js', () => ({ User: { findById: vi.fn() } }))

function request(userId?: string) {
  return {
    ip: '192.0.2.10',
    session: { userId },
  } as unknown as Request
}

describe('recordAuditEvent', () => {
  beforeEach(() => vi.clearAllMocks())

  it('stores the actor and explicitly supplied safe event metadata', async () => {
    vi.mocked(User.findById).mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({ email: 'admin@example.test' }),
      }),
    } as never)
    vi.mocked(AuditLog.create).mockResolvedValue({} as never)

    await recordAuditEvent(request('admin-id'), {
      action: 'user.role.update',
      targetType: 'user',
      targetId: 'target-id',
      targetLabel: 'user@example.test',
      details: { previousRole: 'user', newRole: 'admin' },
    })

    expect(AuditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      actorId: 'admin-id',
      actorEmail: 'admin@example.test',
      action: 'user.role.update',
      targetType: 'user',
      targetId: 'target-id',
      details: { previousRole: 'user', newRole: 'admin' },
      ipAddress: '192.0.2.10',
    }))
  })

  it('does not throw when the audit store is unavailable', async () => {
    vi.mocked(User.findById).mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockResolvedValue({ email: 'admin@example.test' }),
      }),
    } as never)
    vi.mocked(AuditLog.create).mockRejectedValue(new Error('database unavailable'))

    await expect(recordAuditEvent(request('admin-id'), {
      action: 'auth.logout',
      targetType: 'session',
    })).resolves.toBeUndefined()
  })
})
