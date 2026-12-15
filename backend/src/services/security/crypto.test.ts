import { afterEach, describe, expect, it } from 'vitest'
import { decryptSecret, encryptSecret } from './crypto.js'

const originalKey = process.env.PROXOS_ENCRYPTION_KEY

afterEach(() => {
  if (originalKey === undefined) delete process.env.PROXOS_ENCRYPTION_KEY
  else process.env.PROXOS_ENCRYPTION_KEY = originalKey
})

describe('credential encryption', () => {
  it('encrypts and decrypts a secret without storing plaintext', () => {
    process.env.PROXOS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64')
    const secret = 'PVEV1!example-token-secret'
    const encrypted = encryptSecret(secret)

    expect(encrypted.ciphertext).not.toContain(secret)
    expect(decryptSecret(encrypted)).toBe(secret)
  })

  it('rejects tampered ciphertext', () => {
    process.env.PROXOS_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64')
    const encrypted = encryptSecret('sensitive-token')
    const tampered = { ...encrypted, ciphertext: Buffer.from('tampered').toString('base64') }

    expect(() => decryptSecret(tampered)).toThrow()
  })

  it('rejects a key with the wrong length', () => {
    process.env.PROXOS_ENCRYPTION_KEY = Buffer.alloc(16).toString('base64')
    expect(() => encryptSecret('secret')).toThrow(/32-byte key/)
  })
})
