import test from 'node:test'
import assert from 'node:assert/strict'
import { createRandomService } from '../service/randomService.js'

function createService ({
  saved = null,
  selected = null,
  user = null,
  places = [],
  fallback = true,
  random = () => 0
} = {}) {
  const calls = []
  const service = createRandomService({
    userRepository: {
      findByLineUserId: async userId => {
        calls.push(['findUser', userId])
        return user
      }
    },
    restaurantRepository: {
      sampleOne: async contextKey => {
        calls.push(['sample', contextKey])
        return saved
      },
      incrementChoice: async (contextKey, place) => {
        calls.push(['increment', contextKey, place.name])
        return selected || place
      }
    },
    postbackStateRepository: {
      create: async state => {
        calls.push(['state', state])
        return 'state-1'
      }
    },
    googlePlaces: {
      searchNearby: async query => {
        calls.push(['google', query])
        return { places, nextPageToken: null }
      },
      getPhotoUrl: reference => reference ? `https://photo/${reference}` : null
    },
    placesFallbackWhenEmpty: fallback,
    random
  })
  return { service, calls }
}

test('random service prefers a saved restaurant and records the choice', async () => {
  const saved = { placeId: 'p1', name: '收藏餐廳', photoReference: 'photo' }
  const { service, calls } = createService({
    saved,
    selected: { ...saved, timesChosen: 2 }
  })

  const result = await service.chooseRandom({
    actorUserId: 'U1',
    contextKey: 'G1',
    radius: 1500
  })

  assert.equal(result.ok, true)
  assert.equal(result.source, 'saved')
  assert.equal(result.place.name, '收藏餐廳')
  assert.equal(result.place.isSaved, true)
  assert.equal(result.place.photoUrl, 'https://photo/photo')
  assert.deepEqual(calls[1], ['increment', 'G1', '收藏餐廳'])
  assert.equal(calls.some(([name]) => name === 'google'), false)
})

test('random service asks for location when the list is empty', async () => {
  const { service, calls } = createService()
  const result = await service.chooseRandom({
    actorUserId: 'U1',
    contextKey: 'U1',
    radius: 1500
  })

  assert.equal(result.code, 'LOCATION_REQUIRED')
  assert.equal(calls.some(([name]) => name === 'google'), false)
})

test('random service uses Google Places fallback without saving it', async () => {
  const { service, calls } = createService({
    user: { lastLocation: { lat: 25, lng: 121 } },
    places: [{ placeId: 'p1', name: '甲' }, { placeId: 'p2', name: '乙' }],
    random: () => 0.75
  })
  const result = await service.chooseRandom({
    actorUserId: 'U1',
    contextKey: 'U1',
    radius: 3000
  })

  assert.equal(result.ok, true)
  assert.equal(result.source, 'google_places')
  assert.equal(result.place.name, '乙')
  assert.equal(result.place.isSaved, false)
  assert.deepEqual(
    calls.find(([name]) => name === 'google'),
    ['google', { lat: 25, lng: 121, radius: 3000 }]
  )
  assert.equal(calls.some(([name]) => name === 'increment'), false)
})

test('random service can disable the Google Places fallback', async () => {
  const { service, calls } = createService({ fallback: false })
  const result = await service.chooseRandom({
    actorUserId: 'U1',
    contextKey: 'U1',
    radius: 1500
  })

  assert.equal(result.code, 'LIST_EMPTY')
  assert.equal(calls.some(([name]) => name === 'findUser'), false)
})
