import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12
const AUTH_TAG_LENGTH = 16

function getEncryptionKey(): Buffer {
  const encoded = process.env.PROXOS_ENCRYPTION_KEY
  if (!encoded) {
    throw new Error('PROXOS_ENCRYPTION_KEY is required to encrypt stored credentials.')
  }

  const key = Buffer.from(encoded, 'base64')
  if (key.length !== 32) {
    throw new Error('PROXOS_ENCRYPTION_KEY must be a base64-encoded 32-byte key.')
  }
  return key
}

export interface EncryptedValue {
  ciphertext: string
  iv: string
  authTag: string
}

export function encryptSecret(plaintext: string): EncryptedValue {
  if (!plaintext) throw new Error('Cannot encrypt an empty secret.')

  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv(ALGORITHM, getEncryptionKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])

  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  }
}

export function decryptSecret(value: EncryptedValue): string {
  const iv = Buffer.from(value.iv, 'base64')
  const authTag = Buffer.from(value.authTag, 'base64')
  const ciphertext = Buffer.from(value.ciphertext, 'base64')

  if (iv.length !== IV_LENGTH || authTag.length !== AUTH_TAG_LENGTH || ciphertext.length === 0) {
    throw new Error('Stored encrypted credential has an invalid format.')
  }

  const decipher = createDecipheriv(ALGORITHM, getEncryptionKey(), iv)
  decipher.setAuthTag(authTag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}
