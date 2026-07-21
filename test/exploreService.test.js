import test from 'node:test'
import assert from 'node:assert/strict'
import { createExploreService } from '../service/exploreService.js'

function place (index) {
  return {
    placeId: `p${index}`,
    name: `餐廳 ${index}`,
    photoReference: index === 0 ? 'photo' : null
  }
}

test('explore service uses location and preserves all Google results across pages', async () => {
  const states = []
  let cached
  const service = createExploreService({
    userRepository: {
      findByLineUserId: async () => ({ lastLocation: { lat: 25, lng: 121 } })
    },
    postbackStateRepository: {
      create: async state => {
        states.push(state)
        return `s${states.length}`
      }
    },
    placeCacheRepository: {
      get: async () => null,
      set: async value => { cached = value }
    },
    googlePlaces: {
      searchNearby: async () => ({
        places: Array.from({ length: 12 }, (_, index) => place(index)),
        nextPageToken: 'google-next'
      }),
      getPhotoUrl: reference => reference ? `https://photo/${reference}` : null
    }
  })

  const result = await service.explore({ actorUserId: 'U1', contextKey: 'U1', radius: 1500 })
  assert.equal(result.ok, true)
  assert.equal(result.places.length, 10)
  assert.equal(result.moreStateId, 's11')
  assert.equal(result.places[0].photoUrl, 'https://photo/photo')
  assert.equal(states[10].payload.remaining.length, 2)
  assert.equal(states[10].payload.nextPageToken, 'google-next')
  assert.equal(cached.places.length, 12)
})

test('explore service asks for location before calling Google', async () => {
  let googleCalls = 0
  const service = createExploreService({
    userRepository: { findByLineUserId: async () => null },
    postbackStateRepository: {},
    placeCacheRepository: {},
    googlePlaces: {
      searchNearby: async () => { googleCalls += 1 },
      getPhotoUrl: () => null
    }
  })

  const result = await service.explore({ actorUserId: 'U1', contextKey: 'U1', radius: 1500 })
  assert.equal(result.code, 'LOCATION_REQUIRED')
  assert.equal(googleCalls, 0)
})

test('explore service recalculates distance for cached places', async () => {
  const service = createExploreService({
    userRepository: {
      findByLineUserId: async () => ({ lastLocation: { lat: 25, lng: 121 } })
    },
    postbackStateRepository: { create: async () => 's1' },
    placeCacheRepository: {
      get: async () => ({
        places: [{
          placeId: 'p1',
          name: '快取餐廳',
          location: { lat: 25, lng: 121 },
          distanceMeters: 9999
        }],
        nextPageToken: null
      })
    },
    googlePlaces: {
      searchNearby: async () => assert.fail('cache hits must not call Google'),
      getPhotoUrl: () => null
    }
  })

  const result = await service.explore({ actorUserId: 'U1', contextKey: 'U1', radius: 1500 })
  assert.equal(result.places[0].distanceMeters, 0)
})
