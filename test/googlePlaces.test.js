import test from 'node:test'
import assert from 'node:assert/strict'
import { createGooglePlacesClient } from '../integration/googlePlaces.js'

function response (data, { ok = true, status = 200 } = {}) {
  return { ok, status, json: async () => data }
}

test('Google Places adapter normalizes nearby results', async () => {
  let requestedUrl
  const client = createGooglePlacesClient({
    apiKey: 'test-key',
    fetchImpl: async url => {
      requestedUrl = url
      return response({
        status: 'OK',
        next_page_token: 'next',
        results: [{
          place_id: 'p1',
          name: '測試餐廳',
          vicinity: '測試地址',
          rating: 4.5,
          geometry: { location: { lat: 25.034, lng: 121.565 } },
          photos: [{ photo_reference: 'photo' }]
        }]
      })
    }
  })

  const result = await client.searchNearby({ lat: 25.033, lng: 121.565, radius: 1500 })
  assert.equal(requestedUrl.searchParams.get('location'), '25.033,121.565')
  assert.equal(requestedUrl.searchParams.get('type'), 'restaurant')
  assert.equal(result.nextPageToken, 'next')
  assert.equal(result.places[0].placeId, 'p1')
  assert.equal(result.places[0].photoReference, 'photo')
  assert.ok(result.places[0].distanceMeters > 0)
})

test('Google Places adapter retries a page token once', async () => {
  const statuses = ['INVALID_REQUEST', 'OK']
  let requests = 0
  let sleeps = 0
  const client = createGooglePlacesClient({
    apiKey: 'test-key',
    fetchImpl: async () => {
      const status = statuses[requests]
      requests += 1
      return response({ status, results: [] })
    },
    sleep: async () => { sleeps += 1 }
  })

  const result = await client.searchNearby({
    lat: 25,
    lng: 121,
    radius: 1500,
    pageToken: 'next'
  })
  assert.equal(requests, 2)
  assert.equal(sleeps, 1)
  assert.deepEqual(result.places, [])
})
