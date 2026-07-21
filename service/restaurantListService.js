export function createRestaurantListService ({
  restaurantRepository,
  postbackStateRepository,
  googlePlaces
}) {
  function decoratePlace (place) {
    return {
      ...place,
      photoUrl: googlePlaces.getPhotoUrl(place.photoReference)
    }
  }

  async function attachState ({ actorUserId, contextKey, place }) {
    const stateId = await postbackStateRepository.create({
      actorUserId,
      contextKey,
      action: 'place',
      payload: { place },
      ttlSeconds: 900
    })
    return { ...decoratePlace(place), stateId, isSaved: true }
  }

  async function list ({ actorUserId, contextKey, limit = 10 }) {
    const restaurants = await restaurantRepository.list(contextKey, { limit })
    const places = await Promise.all(
      restaurants.map(place => attachState({ actorUserId, contextKey, place }))
    )
    return { ok: true, places }
  }

  async function addManual ({ actorUserId, contextKey, contextType, name }) {
    const cleanName = String(name || '').trim()
    if (!cleanName) {
      return { ok: false, code: 'NAME_REQUIRED', text: '請輸入餐廳名稱，例如：新增 八方雲集。' }
    }

    const restaurant = await restaurantRepository.upsert({
      contextKey,
      contextType,
      actorUserId,
      place: { name: cleanName, source: 'manual' }
    })
    return { ok: true, restaurant, text: `已加入：${restaurant.name}` }
  }

  async function loadPlaceState ({ actorUserId, contextKey, stateId }) {
    return postbackStateRepository.load({
      sid: stateId,
      actorUserId,
      contextKey,
      action: 'place'
    })
  }

  async function addFromState ({ actorUserId, contextKey, contextType, stateId }) {
    const state = await loadPlaceState({ actorUserId, contextKey, stateId })
    if (!state) {
      return { ok: false, code: 'STATE_EXPIRED', text: '這間餐廳的操作已過期，請重新探索。' }
    }

    const restaurant = await restaurantRepository.upsert({
      contextKey,
      contextType,
      actorUserId,
      place: state.payload.place
    })
    return { ok: true, restaurant, text: `已加入清單：${restaurant.name}` }
  }

  async function removeByName ({ contextKey, name }) {
    const cleanName = String(name || '').trim()
    if (!cleanName) {
      return { ok: false, code: 'NAME_REQUIRED', text: '請輸入餐廳名稱，例如：移除 八方雲集。' }
    }
    const removed = await restaurantRepository.removeByName(contextKey, cleanName)
    return removed
      ? { ok: true, text: `已移除：${cleanName}` }
      : { ok: false, code: 'NOT_FOUND', text: `清單中找不到「${cleanName}」。` }
  }

  async function removeFromState ({ actorUserId, contextKey, stateId }) {
    const state = await loadPlaceState({ actorUserId, contextKey, stateId })
    if (!state) {
      return { ok: false, code: 'STATE_EXPIRED', text: '這間餐廳的操作已過期，請重新開啟清單。' }
    }
    const place = state.payload.place
    const removed = await restaurantRepository.removeByPlace(contextKey, place)
    return removed
      ? { ok: true, text: `已移除：${place.name}` }
      : { ok: false, code: 'NOT_FOUND', text: `清單中找不到「${place.name}」。` }
  }

  return { list, addManual, addFromState, removeByName, removeFromState }
}
