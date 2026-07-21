import { shortId } from '../util/id.js'

export function createPostbackStateRepository (
  db,
  { clock = () => new Date(), makeId = shortId } = {}
) {
  const collection = db.collection('postback_state')

  async function create ({
    actorUserId,
    contextKey,
    action,
    payload,
    ttlSeconds = 900
  }) {
    const createdAt = clock()
    const expireAt = new Date(createdAt.getTime() + ttlSeconds * 1000)

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const sid = makeId(12)
      try {
        await collection.insertOne({
          sid,
          actorUserId,
          contextKey,
          action,
          payload,
          createdAt,
          expireAt
        })
        return sid
      } catch (error) {
        if (error?.code !== 11000 || attempt === 2) throw error
      }
    }

    throw new Error('Unable to create postback state')
  }

  async function load ({ sid, actorUserId, contextKey, action }) {
    const query = {
      sid,
      actorUserId,
      contextKey,
      expireAt: { $gt: clock() },
      ...(action ? { action } : {})
    }
    const document = await collection.findOne(query)
    return document
      ? {
          sid: document.sid,
          action: document.action,
          payload: document.payload,
          expireAt: document.expireAt
        }
      : null
  }

  function remove (sid) {
    return collection.deleteOne({ sid })
  }

  return { create, load, remove }
}
