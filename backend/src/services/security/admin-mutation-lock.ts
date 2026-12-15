import { randomUUID } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import mongoose from 'mongoose'

const LOCK_ID = new mongoose.Types.ObjectId('000000000000000000000001')
const LOCK_LEASE_MS = 5 *  60 * 1000
const LOCK_WAIT_MS = 10 * 1000

/**
 * Serializes changes that can affect the number of administrators.
 * A single-document atomic claim also works with standalone MongoDB.
 */
export async function withAdminMutationLock<T>(operation: () => Promise<T>): Promise<T> {
  const locks = mongoose.connection.collection('proxos_locks')
  const owner = randomUUID()
  const deadline = Date.now() + LOCK_WAIT_MS
  let acquired = false

  while (!acquired) {
    const now = new Date()
    const expiresAt = new Date(now.getTime() + LOCK_LEASE_MS)
    try {
      await locks.insertOne({ _id: LOCK_ID, owner, expiresAt })
      acquired = true
    } catch (error) {
      const duplicateKey = Boolean(error && typeof error === 'object' && 'code' in error && error.code === 11000)
      if (!duplicateKey) throw error
      const takeover = await locks.updateOne(
        { _id: LOCK_ID, expiresAt: { $lte: now } },
        { $set: { owner, expiresAt } },
      )
      acquired = takeover.modifiedCount === 1
    }

    if (!acquired) {
      if (Date.now() >= deadline) throw new Error('Timed out waiting for the administrator mutation lock.')
      await sleep(50)
    }
  }

  try {
    return await operation()
  } finally {
    // A failed release is recovered through the bounded lease.
    try {
      await locks.deleteOne({ _id: LOCK_ID, owner })
    } catch {
      // Preserve the result of an already completed account mutation.
    }
  }
}
