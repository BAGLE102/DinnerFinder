import { validateRadius } from './radius.js'

export function createRandomService ({
  userRepository,
  restaurantRepository,
  postbackStateRepository,
  googlePlaces,
  placesFallbackWhenEmpty = true,
  random = Math.random
}) {
  function decoratePlace (place) {
    return {
      ...place,
      photoUrl: googlePlaces.getPhotoUrl(place.photoReference)
    }
  }

  async function attachState ({ actorUserId, contextKey, place, isSaved }) {
    const stateId = await postbackStateRepository.create({
      actorUserId,
      contextKey,
      action: 'place',
      payload: { place },
      ttlSeconds: 900
    })
    return { ...decoratePlace(place), stateId, isSaved }
  }

  async function chooseRandom ({ actorUserId, contextKey, radius: requestedRadius }) {
    const radiusResult = validateRadius(requestedRadius)
    if (!radiusResult.ok) return radiusResult

    const saved = await restaurantRepository.sampleOne(contextKey)
    if (saved) {
      const selected = await restaurantRepository.incrementChoice(contextKey, saved)
      return {
        ok: true,
        place: await attachState({ actorUserId, contextKey, place: selected, isSaved: true }),
        source: 'saved'
      }
    }

    if (!placesFallbackWhenEmpty) {
      return { ok: false, code: 'LIST_EMPTY', text: '清單目前是空的，請先新增幾間餐廳。' }
    }

    const user = await userRepository.findByLineUserId(actorUserId)
    const location = user?.lastLocation
    if (!Number.isFinite(location?.lat) || !Number.isFinite(location?.lng)) {
      return {
        ok: false,
        code: 'LOCATION_REQUIRED',
        text: '清單目前是空的；請先傳送位置，我可以從附近幫你挑一間。'
      }
    }

    const result = await googlePlaces.searchNearby({
      lat: location.lat,
      lng: location.lng,
      radius: radiusResult.radius
    })
    if (!result.places.length) {
      return { ok: false, code: 'NO_RESULTS', text: '附近暫時找不到餐廳，換個範圍試試看。' }
    }

    const index = Math.floor(random() * result.places.length)
    const place = result.places[Math.min(index, result.places.length - 1)]
    return {
      ok: true,
      place: await attachState({ actorUserId, contextKey, place, isSaved: false }),
      source: 'google_places'
    }
  }

  return { chooseRandom }
}
