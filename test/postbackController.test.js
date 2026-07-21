import test from 'node:test'
import assert from 'node:assert/strict'
import { createPostbackController } from '../controller/postback.js'

function createHarness () {
  const calls = []
  const replies = []
  const controller = createPostbackController({
    lineClient: {
      replyMessage: async request => { replies.push(request) }
    },
    exploreService: {
      nextPage: async input => {
        calls.push(['more', input])
        return { ok: true, radius: 1500, places: [{ name: '餐廳', stateId: 'p1' }] }
      }
    },
    restaurantListService: {
      addFromState: async input => {
        calls.push(['add', input])
        return { ok: true, text: '已加入' }
      },
      removeFromState: async input => {
        calls.push(['remove', input])
        return { ok: true, text: '已移除' }
      }
    },
    selectionService: {
      chooseFromState: async input => {
        calls.push(['choose', input])
        return { ok: true, text: '已選擇' }
      }
    }
  })
  return { controller, calls, replies }
}

function event (data) {
  return {
    type: 'postback',
    replyToken: 'reply-1',
    source: { type: 'group', groupId: 'G1', userId: 'U1' },
    postback: { data }
  }
}

test('postback controller passes actor, context, and server state to services', async () => {
  for (const action of ['add', 'remove', 'choose', 'explore_more']) {
    const { controller, calls, replies } = createHarness()
    await controller(event(`action=${action}&sid=s1`))

    assert.equal(calls.length, 1)
    assert.deepEqual(calls[0][1], {
      actorUserId: 'U1',
      contextKey: 'G1',
      contextType: 'group',
      stateId: 's1'
    })
    assert.equal(replies.length, 1)
    assert.equal(replies[0].replyToken, 'reply-1')
  }
})

test('postback controller rejects missing and unknown state operations', async () => {
  const { controller, calls, replies } = createHarness()
  await controller(event('action=add'))
  await controller(event('action=unknown&sid=s1'))

  assert.equal(calls.length, 0)
  assert.equal(replies.length, 2)
  assert.match(replies[0].messages[0].text, /不完整/)
  assert.match(replies[1].messages[0].text, /無效或已過期/)
})
