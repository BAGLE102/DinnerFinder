export function getActorUserId (source) {
  return source?.userId || null
}

export function getContext (source) {
  if (source?.groupId) {
    return { contextKey: source.groupId, contextType: 'group' }
  }
  if (source?.roomId) {
    return { contextKey: source.roomId, contextType: 'room' }
  }
  if (source?.userId) {
    return { contextKey: source.userId, contextType: 'user' }
  }
  return { contextKey: null, contextType: null }
}
