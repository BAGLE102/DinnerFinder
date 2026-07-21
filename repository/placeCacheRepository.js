const GRID_STEP = 0.01

function cacheKey ({ lat, lng, radius }) {
  const latitude = (Math.floor(lat / GRID_STEP) * GRID_STEP).toFixed(2)
  const longitude = (Math.floor(lng / GRID_STEP) * GRID_STEP).toFixed(2)
  const normalizedRadius = Math.round(radius / 100) * 100
  return `${latitude},${longitude}@${normalizedRadius}`
}

export function createPlaceCacheRepository (
  db,
  { clock = () => new Date(), ttlSeconds = 120 } = {}
) {
  const collection = db.collection('place_cache')

  async function get (query) {
    const document = await collection.findOne({
      cacheKey: cacheKey(query),
      expireAt: { $gt: clock() }
    })
    return document
      ? {
          places: document.places || [],
          nextPageToken: document.nextPageToken || null
        }
      : null
  }

  async function set ({ lat, lng, radius, places, nextPageToken }) {
    const createdAt = clock()
    const expireAt = new Date(createdAt.getTime() + ttlSeconds * 1000)
    await collection.updateOne(
      { cacheKey: cacheKey({ lat, lng, radius }) },
      {
        $set: {
          cacheKey: cacheKey({ lat, lng, radius }),
          center: { lat, lng },
          radius,
          places,
          nextPageToken: nextPageToken || null,
          createdAt,
          expireAt
        }
      },
      { upsert: true }
    )
  }

  return { get, set }
}
