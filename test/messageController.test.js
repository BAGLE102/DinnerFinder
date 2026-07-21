import test from 'node:test'
import assert from 'node:assert/strict'
import { createMessageController } from '../controller/message.js'

function createHarness (overrides = {}) {
  const replies = []
  const calls = []
  const controller = createMessageController({
    lineClient: {
      replyMessage: async request => {
        replies.push(request)
        return { sentMessages: [] }
      }
    },
    locationService: {
      update: async input => {
        calls.push(['location', input])
        return { ok: true }
      },
      ...overrides.locationService
    },
    exploreService: {
      explore: async input => {
        calls.push(['explore', input])
        return { ok: true, radius: input.radius, places: [{ name: '餐廳', stateId: 's1' }] }
      },
      ...overrides.exploreService
    },
    restaurantListService: {
      list: async () => ({ ok: true, places: [] }),
      addManual: async () => ({ ok: true, text: 'added' }),
      removeByName: async () => ({ ok: true, text: 'removed' }),
      ...overrides.restaurantListService
    },
    randomService: {
      chooseRandom: async input => {
        calls.push(['random', input])
        return { ok: true, place: { name: '隨機餐廳', stateId: 's2' } }
      },
      ...overrides.randomService
    },
    selectionService: {
      chooseByName: async () => ({ ok: true, text: 'chosen' }),
      ...overrides.selectionService
    }
  })
  return { controller, replies, calls }
}

test('message controller passes actor and group context to explore service', async () => {
  const { controller, replies, calls } = createHarness()
  await controller({
    type: 'message',
    replyToken: 'reply',
    source: { type: 'group', groupId: 'G1', userId: 'U1' },
    message: { type: 'text', text: '探索 3000' }
  })

  assert.deepEqual(calls[0], ['explore', {
    actorUserId: 'U1',
    contextKey: 'G1',
    radius: 3000
  }])
  assert.equal(replies.length, 1)
  assert.equal(replies[0].replyToken, 'reply')
  assert.equal(replies[0].messages[0].type, 'flex')
})

test('message controller replies to random and location messages exactly once', async () => {
  const { controller, replies } = createHarness()
  await controller({
    type: 'message',
    replyToken: 'r1',
    source: { type: 'user', userId: 'U1' },
    message: { type: 'text', text: '隨機' }
  })
  await controller({
    type: 'message',
    replyToken: 'r2',
    source: { type: 'user', userId: 'U1' },
    message: { type: 'location', latitude: 25, longitude: 121 }
  })

  assert.equal(replies.length, 2)
  assert.equal(replies[0].messages[0].type, 'flex')
  assert.equal(replies[1].messages[0].type, 'text')
})
