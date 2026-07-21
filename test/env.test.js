import test from 'node:test'
import assert from 'node:assert/strict'
import { loadConfig } from '../config/env.js'

const completeEnvironment = {
  LINE_CHANNEL_ACCESS_TOKEN: 'token',
  LINE_CHANNEL_SECRET: 'secret',
  GOOGLE_MAPS_API_KEY: 'google',
  MONGODB_URI: 'mongodb://localhost:27017',
  MONGODB_DB: 'test'
}

test('loadConfig returns canonical configuration', () => {
  const config = loadConfig(completeEnvironment)
  assert.equal(config.app.port, 10000)
  assert.equal(config.mongo.dbName, 'test')
  assert.equal(config.features.placesFallbackWhenEmpty, true)
})

test('loadConfig reports missing required variables without leaking values', () => {
  assert.throws(
    () => loadConfig({ ...completeEnvironment, LINE_CHANNEL_SECRET: '' }),
    /LINE_CHANNEL_SECRET is required/
  )
})
