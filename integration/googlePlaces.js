import { distanceInMeters } from '../util/distance.js'

const ENDPOINT = 'https://maps.googleapis.com/maps/api/place/nearbysearch/json'

export class GooglePlacesError extends Error {
  constructor (message, { status, cause } = {}) {
    super(message, { cause })
    this.name = 'GooglePlacesError'
    this.status = status
  }
}

function delay (milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds))
}

function normalizePlace (place, origin) {
  const location = place.geometry?.location
  const normalizedLocation = Number.isFinite(location?.lat) && Number.isFinite(location?.lng)
    ? { lat: location.lat, lng: location.lng }
    : null

  return {
    placeId: place.place_id,
    name: place.name || '未命名餐廳',
    address: place.vicinity || place.formatted_address || '',
    location: normalizedLocation,
    rating: Number.isFinite(place.rating) ? place.rating : null,
    userRatingsTotal: Number.isFinite(place.user_ratings_total) ? place.user_ratings_total : null,
    priceLevel: Number.isFinite(place.price_level) ? place.price_level : null,
    photoReference: place.photos?.[0]?.photo_reference || null,
    distanceMeters: normalizedLocation ? distanceInMeters(origin, normalizedLocation) : null,
    source: 'google_places'
  }
}

export function createGooglePlacesClient ({
  apiKey,
  timeoutMs = 8000,
  fetchImpl = globalThis.fetch,
  sleep = delay
}) {
  if (!apiKey) throw new Error('Google Maps API key is required')
  if (typeof fetchImpl !== 'function') throw new Error('fetch implementation is required')

  async function request (params) {
    const url = new URL(ENDPOINT)
    for (const [key, value] of Object.entries(params)) {
      if (value != null) url.searchParams.set(key, String(value))
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const response = await fetchImpl(url, { signal: controller.signal })
      if (!response.ok) {
        throw new GooglePlacesError(`Google Places HTTP ${response.status}`, {
          status: response.status
        })
      }
      return await response.json()
    } catch (error) {
      if (error instanceof GooglePlacesError) throw error
      throw new GooglePlacesError('Google Places request failed', { cause: error })
    } finally {
      clearTimeout(timeout)
    }
  }

  async function searchNearby ({ lat, lng, radius = 1500, pageToken = null }) {
    const baseParams = {
      key: apiKey,
      language: 'zh-TW'
    }

    const params = pageToken
      ? { ...baseParams, pagetoken: pageToken }
      : {
          ...baseParams,
          location: `${lat},${lng}`,
          radius,
          type: 'restaurant'
        }

    let data = await request(params)
    if (pageToken && data.status === 'INVALID_REQUEST') {
      await sleep(1500)
      data = await request(params)
    }

    if (data.status === 'ZERO_RESULTS') {
      return { places: [], nextPageToken: null }
    }
    if (data.status !== 'OK') {
      throw new GooglePlacesError(`Google Places status: ${data.status}`, {
        status: data.status
      })
    }

    const origin = { lat, lng }
    const places = (data.results || [])
      .filter(place => place?.place_id)
      .map(place => normalizePlace(place, origin))

    return {
      places,
      nextPageToken: data.next_page_token || null
    }
  }

  function getPhotoUrl (photoReference) {
    if (!photoReference) return null
    const url = new URL('https://maps.googleapis.com/maps/api/place/photo')
    url.searchParams.set('maxwidth', '1200')
    url.searchParams.set('photo_reference', photoReference)
    url.searchParams.set('key', apiKey)
    return url.toString()
  }

  return { searchNearby, getPhotoUrl }
}
