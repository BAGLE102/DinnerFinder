import { createQuickReply } from './quickReply.js'
import { textMessage } from './text.js'

function distanceText (distanceMeters) {
  if (!Number.isFinite(distanceMeters)) return null
  if (distanceMeters >= 1000) return `${(distanceMeters / 1000).toFixed(1)} km`
  return `${distanceMeters} m`
}

function mapUrl (place) {
  if (place.placeId) {
    const url = new URL('https://www.google.com/maps/search/')
    url.searchParams.set('api', '1')
    url.searchParams.set('query', place.name)
    url.searchParams.set('query_place_id', place.placeId)
    return url.toString()
  }
  if (Number.isFinite(place.location?.lat) && Number.isFinite(place.location?.lng)) {
    const url = new URL('https://www.google.com/maps/search/')
    url.searchParams.set('api', '1')
    url.searchParams.set('query', `${place.location.lat},${place.location.lng}`)
    return url.toString()
  }
  return null
}

export function restaurantBubble (place) {
  const name = String(place.name || '未命名餐廳').slice(0, 40)
  const metrics = []
  if (Number.isFinite(place.rating)) {
    metrics.push({ type: 'text', text: `⭐ ${place.rating}`, size: 'sm', color: '#777777' })
  }
  const distance = distanceText(place.distanceMeters)
  if (distance) {
    metrics.push({ type: 'text', text: distance, size: 'sm', color: '#777777' })
  }

  const bodyContents = [
    { type: 'text', text: name, weight: 'bold', size: 'lg', wrap: true }
  ]
  if (metrics.length) {
    bodyContents.push({
      type: 'box',
      layout: 'baseline',
      spacing: 'sm',
      contents: metrics
    })
  }
  if (place.address) {
    bodyContents.push({
      type: 'text',
      text: place.address,
      size: 'sm',
      color: '#555555',
      wrap: true
    })
  }

  const footerContents = []
  if (place.stateId) {
    footerContents.push({
      type: 'button',
      style: 'primary',
      height: 'sm',
      action: {
        type: 'postback',
        label: '就吃這間',
        data: `action=choose&sid=${encodeURIComponent(place.stateId)}`,
        displayText: `就吃 ${name}`
      }
    })
    footerContents.push({
      type: 'button',
      style: 'secondary',
      height: 'sm',
      action: {
        type: 'postback',
        label: place.isSaved ? '移除清單' : '加入清單',
        data: `action=${place.isSaved ? 'remove' : 'add'}&sid=${encodeURIComponent(place.stateId)}`,
        displayText: `${place.isSaved ? '移除' : '加入'} ${name}`
      }
    })
  }

  const url = mapUrl(place)
  if (url) {
    footerContents.push({
      type: 'button',
      style: 'link',
      height: 'sm',
      action: { type: 'uri', label: '在地圖開啟', uri: url }
    })
  }

  const bubble = {
    type: 'bubble',
    body: {
      type: 'box',
      layout: 'vertical',
      spacing: 'sm',
      contents: bodyContents
    },
    ...(footerContents.length
      ? {
          footer: {
            type: 'box',
            layout: 'vertical',
            spacing: 'sm',
            contents: footerContents
          }
        }
      : {})
  }

  if (place.photoUrl?.startsWith('https://')) {
    bubble.hero = {
      type: 'image',
      url: place.photoUrl,
      size: 'full',
      aspectRatio: '20:13',
      aspectMode: 'cover'
    }
  }

  return bubble
}

export function restaurantMessage ({ title, places, moreStateId = null, single = false }) {
  if (!places?.length) return textMessage('目前沒有找到餐廳。')

  const bubbles = places.slice(0, 10).map(restaurantBubble)
  return {
    type: 'flex',
    altText: String(title || '餐廳清單').slice(0, 400),
    contents: single
      ? bubbles[0]
      : { type: 'carousel', contents: bubbles },
    quickReply: createQuickReply({ moreStateId })
  }
}
