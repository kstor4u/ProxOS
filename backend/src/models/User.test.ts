import { describe, expect, it } from 'vitest'
import { User } from './User.js'

describe('User schema security defaults', () => {
  it('defaults new accounts to the non-privileged user role', () => {
    const user = new User({ email: 'user@example.invalid', passwordHash: 'hash' })
    expect(user.role).toBe('user')
  })

  it('starts session versions at zero', () => {
    const user = new User({ email: 'user@example.invalid', passwordHash: 'hash' })
    expect(user.sessionVersion).toBe(0)
  })

  it('defines a unique partial index for the single initial administrator', () => {
    const index = User.schema.indexes().find(([fields, options]) =>
      fields.isInitialAdmin === 1 && options.name === 'one_initial_admin',
    )

    expect(index).toBeDefined()
    expect(index?.[1]).toMatchObject({
      unique: true,
      partialFilterExpression: { isInitialAdmin: true },
    })
  })
})
