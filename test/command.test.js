import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCommand } from '../controller/command.js'

test('parseCommand supports Chinese and English commands', () => {
  assert.deepEqual(parseCommand('探索 3000'), { name: 'explore', radius: 3000 })
  assert.deepEqual(parseCommand('explore'), { name: 'explore', radius: 1500 })
  assert.deepEqual(parseCommand('隨機'), { name: 'random', radius: 1500 })
  assert.deepEqual(parseCommand('random 5000'), { name: 'random', radius: 5000 })
  assert.deepEqual(parseCommand('我的餐廳'), { name: 'list' })
  assert.deepEqual(parseCommand('GET'), { name: 'list' })
})

test('parseCommand keeps restaurant names containing spaces', () => {
  assert.deepEqual(parseCommand('新增 好 吃 餐廳'), {
    name: 'add',
    argument: '好 吃 餐廳'
  })
  assert.deepEqual(parseCommand('remove Test Shop'), {
    name: 'remove',
    argument: 'Test Shop'
  })
})

test('parseCommand identifies invalid radius and unknown commands', () => {
  assert.deepEqual(parseCommand('探索 abc'), { name: 'invalid_radius' })
  assert.deepEqual(parseCommand('晚餐'), { name: 'unknown', input: '晚餐' })
})
