export function createSelectionService ({
  restaurantRepository,
  postbackStateRepository
}) {
  async function chooseByName ({ contextKey, name }) {
    const cleanName = String(name || '').trim()
    if (!cleanName) {
      return { ok: false, code: 'NAME_REQUIRED', text: '請輸入餐廳名稱，例如：選擇 八方雲集。' }
    }

    const restaurant = await restaurantRepository.findByName(contextKey, cleanName)
    if (!restaurant) {
      return { ok: false, code: 'NOT_FOUND', text: `清單中找不到「${cleanName}」。` }
    }
    const selected = await restaurantRepository.incrementChoice(contextKey, restaurant)
    return { ok: true, restaurant: selected, text: `今天就吃：${selected.name}` }
  }

  async function chooseFromState ({ actorUserId, contextKey, stateId }) {
    const state = await postbackStateRepository.load({
      sid: stateId,
      actorUserId,
      contextKey,
      action: 'place'
    })
    if (!state) {
      return { ok: false, code: 'STATE_EXPIRED', text: '這間餐廳的操作已過期，請重新探索。' }
    }

    const place = state.payload.place
    const saved = await restaurantRepository.findByPlace(contextKey, place)
    const selected = saved
      ? await restaurantRepository.incrementChoice(contextKey, saved)
      : place

    return {
      ok: true,
      restaurant: selected,
      recorded: Boolean(saved),
      text: `今天就吃：${selected.name}`
    }
  }

  return { chooseByName, chooseFromState }
}
