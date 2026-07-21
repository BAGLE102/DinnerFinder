export function createUserRepository (db, { clock = () => new Date() } = {}) {
  const collection = db.collection('users')

  async function upsert ({ lineUserId, displayName, pictureUrl }) {
    const now = clock()
    await collection.updateOne(
      { lineUserId },
      {
        $set: {
          lineUserId,
          updatedAt: now,
          ...(displayName ? { displayName } : {}),
          ...(pictureUrl ? { pictureUrl } : {})
        },
        $setOnInsert: { createdAt: now }
      },
      { upsert: true }
    )
    return collection.findOne({ lineUserId })
  }

  async function updateLocation ({ lineUserId, lat, lng, address = '' }) {
    const now = clock()
    await collection.updateOne(
      { lineUserId },
      {
        $set: {
          lineUserId,
          lastLocation: { lat, lng, address, updatedAt: now },
          updatedAt: now
        },
        $setOnInsert: { createdAt: now }
      },
      { upsert: true }
    )
    return collection.findOne({ lineUserId })
  }

  function findByLineUserId (lineUserId) {
    return collection.findOne({ lineUserId })
  }

  return { upsert, updateLocation, findByLineUserId }
}
