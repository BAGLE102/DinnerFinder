import { validateRadius } from './radius.js'
import { distanceInMeters } from '../util/distance.js'

const PAGE_SIZE = 10

export function createExploreService ({
  userRepository,
  postbackStateRepository,
  placeCacheRepository,
  googlePlaces
}) {
  function decoratePlace (place) {
    return {
      ...place,
      photoUrl: googlePlaces.getPhotoUrl(place.photoReference)
    }
  }

  async function attachPlaceState ({ actorUserId, contextKey, place }) {
    const stateId = await postbackStateRepository.create({
      actorUserId,
      contextKey,
      action: 'place',
      payload: { place },
      ttlSeconds: 900
    })
    return { ...decoratePlace(place), stateId, isSaved: false }
  }

  async function buildPage ({
    actorUserId,
    contextKey,
    lat,
    lng,
    radius,
    places,
    nextPageToken
  }) {
    const visible = places.slice(0, PAGE_SIZE)
    const remaining = places.slice(PAGE_SIZE)
    const preparedPlaces = await Promise.all(
      visible.map(place => attachPlaceState({ actorUserId, contextKey, place }))
    )

    let moreStateId = null
    if (remaining.length || nextPageToken) {
      moreStateId = await postbackStateRepository.create({
        actorUserId,
        contextKey,
        action: 'explore_more',
        payload: {
          lat,
          lng,
          radius,
          remaining,
          nextPageToken: nextPageToken || null
        },
        ttlSeconds: 900
      })
    }

    return {
      ok: true,
      places: preparedPlaces,
      moreStateId,
      radius
    }
  }

  async function explore ({ actorUserId, contextKey, radius: requestedRadius }) {
    if (!actorUserId || !contextKey) {
      return { ok: false, code: 'CONTEXT_REQUIRED', text: '目前無法識別這個對話。' }
    }

    const radiusResult = validateRadius(requestedRadius)
    if (!radiusResult.ok) return radiusResult

    const user = await userRepository.findByLineUserId(actorUserId)
    const location = user?.lastLocation
    if (!Number.isFinite(location?.lat) || !Number.isFinite(location?.lng)) {
      return {
        ok: false,
        code: 'LOCATION_REQUIRED',
        text: '請先傳送位置，我才能幫你搜尋附近餐廳。'
      }
    }

    const query = {
      lat: location.lat,
      lng: location.lng,
      radius: radiusResult.radius
    }
    let result = await placeCacheRepository.get(query)
    if (!result) {
      result = await googlePlaces.searchNearby(query)
      await placeCacheRepository.set({ ...query, ...result })
    }

    const places = result.places.map(place => ({
      ...place,
      distanceMeters: place.location
        ? distanceInMeters(query, place.location)
        : null
    }))

    return buildPage({
      actorUserId,
      contextKey,
      ...query,
      ...result,
      places
    })
  }

  async function nextPage ({ actorUserId, contextKey, stateId }) {
    const state = await postbackStateRepository.load({
      sid: stateId,
      actorUserId,
      contextKey,
      action: 'explore_more'
    })
    if (!state) {
      return { ok: false, code: 'STATE_EXPIRED', text: '這份餐廳清單已過期，請重新探索。' }
    }

    const { lat, lng, radius } = state.payload
    let places = state.payload.remaining || []
    let nextPageToken = state.payload.nextPageToken || null

    if (!places.length && nextPageToken) {
      const result = await googlePlaces.searchNearby({
        lat,
        lng,
        radius,
        pageToken: nextPageToken
      })
      places = result.places
      nextPageToken = result.nextPageToken
    }

    return buildPage({
      actorUserId,
      contextKey,
      lat,
      lng,
      radius,
      places,
      nextPageToken
    })
  }

  return { explore, nextPage }
}
