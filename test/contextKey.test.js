import test from 'node:test'
import assert from 'node:assert/strict'
import { getActorUserId, getContext } from '../util/contextKey.js'

test('getContext prefers group and room over user context', () => {
  assert.deepEqual(
    getContext({ type: 'group', groupId: 'G1', userId: 'U1' }),
    { contextKey: 'G1', contextType: 'group' }
  )
  assert.deepEqual(
    getContext({ type: 'room', roomId: 'R1', userId: 'U1' }),
    { contextKey: 'R1', contextType: 'room' }
  )
  assert.deepEqual(
    getContext({ type: 'user', userId: 'U1' }),
    { contextKey: 'U1', contextType: 'user' }
  )
})

test('getActorUserId always identifies the person performing the action', () => {
  assert.equal(getActorUserId({ groupId: 'G1', userId: 'U1' }), 'U1')
  assert.equal(getActorUserId({ groupId: 'G1' }), null)
})
