import { compactObject, normalizeName } from '../util/normalize.js'

function placeFilter (contextKey, place) {
  if (place.placeId) return { contextKey, placeId: place.placeId }
  return { contextKey, normalizedName: normalizeName(place.name) }
}

function upsertFilter (contextKey, place) {
  const normalizedName = normalizeName(place.name)
  if (!place.placeId) return { contextKey, normalizedName }
  return {
    contextKey,
    $or: [
      { placeId: place.placeId },
      { normalizedName }
    ]
  }
}

function toDomain (document) {
  if (!document) return null
  return {
    id: document._id?.toString(),
    contextKey: document.contextKey,
    contextType: document.contextType,
    placeId: document.placeId || null,
    name: document.name,
    address: document.address || '',
    location: document.location || null,
    rating: document.rating ?? null,
    userRatingsTotal: document.userRatingsTotal ?? null,
    priceLevel: document.priceLevel ?? null,
    photoReference: document.photoReference || null,
    source: document.source || 'manual',
    timesChosen: document.timesChosen || 0,
    lastChosenAt: document.lastChosenAt || null,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    isSaved: true
  }
}

export function createRestaurantRepository (db, { clock = () => new Date() } = {}) {
  const collection = db.collection('restaurants')

  async function upsert ({ contextKey, contextType, actorUserId, place }) {
    const filter = upsertFilter(contextKey, place)
    const now = clock()
    const fields = compactObject({
      contextKey,
      contextType,
      placeId: place.placeId || undefined,
      normalizedName: normalizeName(place.name),
      name: place.name.trim(),
      address: place.address || '',
      location: place.location || null,
      rating: place.rating ?? null,
      userRatingsTotal: place.userRatingsTotal ?? null,
      priceLevel: place.priceLevel ?? null,
      photoReference: place.photoReference || null,
      source: place.source || 'manual',
      updatedAt: now
    })

    await collection.updateOne(
      filter,
      {
        $set: fields,
        $setOnInsert: {
          createdAt: now,
          createdBy: actorUserId,
          timesChosen: 0
        }
      },
      { upsert: true }
    )

    return toDomain(await collection.findOne(filter))
  }

  async function list (contextKey, { limit = 10 } = {}) {
    const documents = await collection
      .find({ contextKey })
      .sort({ updatedAt: -1 })
      .limit(limit)
      .toArray()
    return documents.map(toDomain)
  }

  function findByName (contextKey, name) {
    return collection
      .findOne({ contextKey, normalizedName: normalizeName(name) })
      .then(toDomain)
  }

  function findByPlace (contextKey, place) {
    return collection.findOne(placeFilter(contextKey, place)).then(toDomain)
  }

  async function removeByName (contextKey, name) {
    const result = await collection.deleteOne({
      contextKey,
      normalizedName: normalizeName(name)
    })
    return result.deletedCount === 1
  }

  async function removeByPlace (contextKey, place) {
    const result = await collection.deleteOne(placeFilter(contextKey, place))
    return result.deletedCount === 1
  }

  async function sampleOne (contextKey) {
    const documents = await collection.aggregate([
      { $match: { contextKey } },
      { $sample: { size: 1 } }
    ]).toArray()
    return toDomain(documents[0])
  }

  async function incrementChoice (contextKey, place) {
    const filter = placeFilter(contextKey, place)
    const now = clock()
    const result = await collection.findOneAndUpdate(
      filter,
      {
        $inc: { timesChosen: 1 },
        $set: { lastChosenAt: now, updatedAt: now }
      },
      { returnDocument: 'after' }
    )
    return toDomain(result)
  }

  return {
    upsert,
    list,
    findByName,
    findByPlace,
    removeByName,
    removeByPlace,
    sampleOne,
    incrementChoice
  }
}
