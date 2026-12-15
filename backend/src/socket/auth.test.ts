import { describe, expect, it } from 'vitest'
import { getSocketUserId } from './auth.js'

describe('getSocketUserId', () => {
  it('returns the authenticated session user id', () => {
    expect(getSocketUserId({ userId: 'user-123' })).toBe('user-123')
  })

  it('rejects a missing session', () => {
    expect(getSocketUserId(undefined)).toBeNull()
  })

  it('rejects a missing user id', () => {
    expect(getSocketUserId({})).toBeNull()
  })

  it('rejects an empty or whitespace-only user id', () => {
    expect(getSocketUserId({ userId: '' })).toBeNull()
    expect(getSocketUserId({ userId: '   ' })).toBeNull()
  })
})
