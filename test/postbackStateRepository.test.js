import test from 'node:test'
import assert from 'node:assert/strict'
import { createPostbackStateRepository } from '../repository/postbackStateRepository.js'

function createCollection () {
  const documents = []
  return {
    documents,
    async insertOne (document) {
      documents.push(document)
    },
    async findOne (query) {
      return documents.find(document =>
        document.sid === query.sid &&
        document.actorUserId === query.actorUserId &&
        document.contextKey === query.contextKey &&
        (!query.action || document.action === query.action) &&
        document.expireAt > query.expireAt.$gt
      ) || null
    },
    async deleteOne ({ sid }) {
      const index = documents.findIndex(document => document.sid === sid)
      if (index === -1) return { deletedCount: 0 }
      documents.splice(index, 1)
      return { deletedCount: 1 }
    }
  }
}

test('postback state validates actor, context, action, and expiry', async () => {
  const collection = createCollection()
  let now = new Date('2026-01-01T00:00:00Z')
  const repository = createPostbackStateRepository(
    { collection: () => collection },
    { clock: () => now, makeId: () => 's1' }
  )

  const sid = await repository.create({
    actorUserId: 'U1',
    contextKey: 'G1',
    action: 'place',
    payload: { place: { name: '餐廳' } },
    ttlSeconds: 60
  })
  assert.equal(sid, 's1')
  assert.ok(await repository.load({
    sid,
    actorUserId: 'U1',
    contextKey: 'G1',
    action: 'place'
  }))
  assert.equal(await repository.load({
    sid,
    actorUserId: 'U2',
    contextKey: 'G1',
    action: 'place'
  }), null)
  assert.equal(await repository.load({
    sid,
    actorUserId: 'U1',
    contextKey: 'U1',
    action: 'place'
  }), null)

  now = new Date('2026-01-01T00:01:01Z')
  assert.equal(await repository.load({
    sid,
    actorUserId: 'U1',
    contextKey: 'G1',
    action: 'place'
  }), null)
})
