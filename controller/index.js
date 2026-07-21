export function createEventHandler ({
  messageController,
  postbackController,
  followController
}) {
  return function handleEvent (event) {
    if (event.type === 'message') return messageController(event)
    if (event.type === 'postback') return postbackController(event)
    if (event.type === 'follow') return followController(event)
    return null
  }
}
