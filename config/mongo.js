import { MongoClient } from 'mongodb'

async function createIndex (collection, keys, options, logger) {
  try {
    await collection.createIndex(keys, options)
  } catch (error) {
    if ([85, 86].includes(error?.code)) {
      logger.warn?.('[Mongo] Existing index has different options', {
        collection: collection.collectionName,
        index: options.name
      })
      return
    }
    throw error
  }
}

async function ensureIndexes (db, logger) {
  await Promise.all([
    createIndex(
      db.collection('users'),
      { lineUserId: 1 },
      {
        name: 'users_line_user_id_unique',
        unique: true,
        partialFilterExpression: { lineUserId: { $type: 'string' } }
      },
      logger
    ),
    createIndex(
      db.collection('restaurants'),
      { contextKey: 1, placeId: 1 },
      {
        name: 'restaurants_context_place_unique',
        unique: true,
        partialFilterExpression: {
          contextKey: { $type: 'string' },
          placeId: { $type: 'string' }
        }
      },
      logger
    ),
    createIndex(
      db.collection('restaurants'),
      { contextKey: 1, normalizedName: 1 },
      {
        name: 'restaurants_context_name_unique',
        unique: true,
        partialFilterExpression: {
          contextKey: { $type: 'string' },
          normalizedName: { $type: 'string' }
        }
      },
      logger
    ),
    createIndex(
      db.collection('restaurants'),
      { contextKey: 1, updatedAt: -1 },
      { name: 'restaurants_context_updated' },
      logger
    ),
    createIndex(
      db.collection('postback_state'),
      { sid: 1 },
      { name: 'postback_state_sid_unique', unique: true },
      logger
    ),
    createIndex(
      db.collection('postback_state'),
      { expireAt: 1 },
      { name: 'postback_state_ttl', expireAfterSeconds: 0 },
      logger
    ),
    createIndex(
      db.collection('place_cache'),
      { cacheKey: 1 },
      { name: 'place_cache_key_unique', unique: true },
      logger
    ),
    createIndex(
      db.collection('place_cache'),
      { expireAt: 1 },
      { name: 'place_cache_ttl', expireAfterSeconds: 0 },
      logger
    )
  ])
}

export async function connectMongo ({ uri, dbName }, { logger = console } = {}) {
  const client = new MongoClient(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 10000
  })

  await client.connect()
  const db = client.db(dbName)
  await db.command({ ping: 1 })
  await ensureIndexes(db, logger)
  logger.info?.('[Mongo] Connected', { dbName })

  return {
    client,
    db,
    close: () => client.close()
  }
}
