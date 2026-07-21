import test from 'node:test'
import assert from 'node:assert/strict'
import { distanceInMeters } from '../util/distance.js'

test('distanceInMeters returns zero for the same point', () => {
  const point = { lat: 25.033, lng: 121.565 }
  assert.equal(distanceInMeters(point, point), 0)
})

test('distanceInMeters returns null for invalid coordinates', () => {
  assert.equal(distanceInMeters({ lat: 25 }, { lat: 25, lng: 121 }), null)
})
