import mongoose from 'mongoose'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { withAdminMutationLock } from './admin-mutation-lock.js'

type LockDocument = { _id: unknown; owner: string; expiresAt: Date }

function duplicateKeyError() {
  return Object.assign(new Error('duplicate key'), { code: 11000 })
}

function fakeCollection(initial?: LockDocument) {
  let document = initial
  const insertOne = vi.fn(async (value: LockDocument) => {
    if (document) throw duplicateKeyError()
    document = value
    return { acknowledged: true, insertedId: value._id }
  })
  const updateOne = vi.fn(async (filter: { expiresAt?: { $lte: Date } }, update: { $set: LockDocument }) => {
    if (document && filter.expiresAt && document.expiresAt <= filter.expiresAt.$lte) {
      document = update.$set
      return { acknowledged: true, matchedCount: 1, modifiedCount: 1 }
    }
    return { acknowledged: true, matchedCount: 0, modifiedCount: 0 }
  })
  const deleteOne = vi.fn(async (filter: { owner: string }) => {
    if (document?.owner === filter.owner) {
      document = undefined
      return { acknowledged: true, deletedCount: 1 }
    }
    return { acknowledged: true, deletedCount: 0 }
  })
  return {
    collection: { insertOne, updateOne, deleteOne },
    get document() { return document },
  }
}

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => { resolve = done })
  return { promise, resolve }
}

describe('withAdminMutationLock', () => {
  afterEach(() => vi.restoreAllMocks())

  it('releases the lock after a successful operation', async () => {
    const fake = fakeCollection()
    vi.spyOn(mongoose.connection, 'collection').mockReturnValue(fake.collection as never)

    await expect(withAdminMutationLock(async () => 'done')).resolves.toBe('done')
    expect(fake.collection.insertOne).toHaveBeenCalledOnce()
    expect(fake.collection.deleteOne).toHaveBeenCalledOnce()
    expect(fake.document).toBeUndefined()
  })

  it('releases the lock when the operation throws', async () => {
    const fake = fakeCollection()
    vi.spyOn(mongoose.connection, 'collection').mockReturnValue(fake.collection as never)

    await expect(withAdminMutationLock(async () => {
      throw new Error('mutation failed')
    })).rejects.toThrow('mutation failed')
    expect(fake.collection.deleteOne).toHaveBeenCalledOnce()
    expect(fake.document).toBeUndefined()
  })

  it('serializes concurrent administrator mutations', async () => {
    const fake = fakeCollection()
    vi.spyOn(mongoose.connection, 'collection').mockReturnValue(fake.collection as never)
    const firstStarted = deferred()
    const releaseFirst = deferred()
    const order: string[] = []

    const first = withAdminMutationLock(async () => {
      order.push('first-start')
      firstStarted.resolve()
      await releaseFirst.promise
      order.push('first-end')
    })
    await firstStarted.promise

    const second = withAdminMutationLock(async () => {
      order.push('second-start')
    })

    await new Promise((resolve) => setTimeout(resolve, 80))
    expect(order).toEqual(['first-start'])
    releaseFirst.resolve()
    await Promise.all([first, second])

    expect(order).toEqual(['first-start', 'first-end', 'second-start'])
    expect(fake.document).toBeUndefined()
  })

  it('takes over an expired lock atomically', async () => {
    const expired = {
      _id: new mongoose.Types.ObjectId('000000000000000000000001'),
      owner: 'stale-owner',
      expiresAt: new Date(Date.now() - 60_000),
    }
    const fake = fakeCollection(expired)
    vi.spyOn(mongoose.connection, 'collection').mockReturnValue(fake.collection as never)

    await expect(withAdminMutationLock(async () => 'recovered')).resolves.toBe('recovered')
    expect(fake.collection.updateOne).toHaveBeenCalledOnce()
    expect(fake.collection.deleteOne).toHaveBeenCalledOnce()
    expect(fake.document).toBeUndefined()
  })

  it('does not release a lock owned by another operation', async () => {
    const fake = fakeCollection()
    vi.spyOn(mongoose.connection, 'collection').mockReturnValue(fake.collection as never)
    const release = deferred()
    const started = deferred()

    const running = withAdminMutationLock(async () => {
      started.resolve()
      await release.promise
    })
    await started.promise

    const owner = fake.document?.owner
    expect(owner).toBeTruthy()
    // Simulate lease takeover before the original operation reaches its finally block.
    if (fake.document) fake.document.owner = 'replacement-owner'
    release.resolve()
    await running

    expect(fake.collection.deleteOne).toHaveBeenCalledWith(expect.objectContaining({ owner }))
    expect(fake.document?.owner).toBe('replacement-owner')
  })
})
