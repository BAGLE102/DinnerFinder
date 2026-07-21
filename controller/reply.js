export function reply (lineClient, replyToken, messages) {
  const list = Array.isArray(messages) ? messages : [messages]
  return lineClient.replyMessage({ replyToken, messages: list })
}
