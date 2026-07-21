function validLatitude (value) {
  return Number.isFinite(value) && value >= -90 && value <= 90
}

function validLongitude (value) {
  return Number.isFinite(value) && value >= -180 && value <= 180
}

export function createLocationService ({ userRepository }) {
  async function ensureUser ({ actorUserId, displayName, pictureUrl }) {
    if (!actorUserId) return { ok: false, code: 'ACTOR_REQUIRED', text: '無法識別使用者。' }
    const user = await userRepository.upsert({
      lineUserId: actorUserId,
      displayName,
      pictureUrl
    })
    return { ok: true, user }
  }

  async function update ({ actorUserId, latitude, longitude, address = '' }) {
    if (!actorUserId) return { ok: false, code: 'ACTOR_REQUIRED', text: '無法識別使用者。' }
    if (!validLatitude(latitude) || !validLongitude(longitude)) {
      return { ok: false, code: 'INVALID_LOCATION', text: '位置格式不正確，請重新傳送位置。' }
    }

    const user = await userRepository.updateLocation({
      lineUserId: actorUserId,
      lat: latitude,
      lng: longitude,
      address
    })
    return { ok: true, user }
  }

  return { ensureUser, update }
}
