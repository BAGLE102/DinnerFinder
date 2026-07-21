import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { createApp } from '../app.js'

async function listen (app, t) {
  const server = app.listen(0)
  t.after(() => new Promise(resolve => server.close(resolve)))
  await new Promise(resolve => server.once('listening', resolve))
  return `http://127.0.0.1:${server.address().port}`
}

test('health endpoint reports a healthy application', async t => {
  const app = createApp({
    channelSecret: 'test-secret',
    eventHandler: async () => null
  })
  const baseUrl = await listen(app, t)
  const response = await fetch(`${baseUrl}/health`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true })
})

test('webhook verifies the LINE signature and dispatches each event', async t => {
  const channelSecret = 'test-secret'
  const received = []
  const app = createApp({
    channelSecret,
    eventHandler: async event => { received.push(event) }
  })
  const baseUrl = await listen(app, t)
  const body = JSON.stringify({
    destination: 'U-bot',
    events: [
      { type: 'follow', replyToken: 'r1', source: { type: 'user', userId: 'U1' } },
      { type: 'unfollow', source: { type: 'user', userId: 'U2' } }
    ]
  })
  const signature = createHmac('sha256', channelSecret).update(body).digest('base64')

  const response = await fetch(`${baseUrl}/webhook`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-line-signature': signature
    },
    body
  })

  assert.equal(response.status, 200)
  assert.deepEqual(received.map(event => event.type), ['follow', 'unfollow'])
})

test('webhook rejects an invalid LINE signature', async t => {
  const app = createApp({
    channelSecret: 'test-secret',
    eventHandler: async () => assert.fail('invalid requests must not be dispatched')
  })
  const baseUrl = await listen(app, t)
  const response = await fetch(`${baseUrl}/webhook`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-line-signature': 'invalid'
    },
    body: JSON.stringify({ events: [] })
  })

  assert.equal(response.status, 401)
})
