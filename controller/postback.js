import { getActorUserId, getContext } from '../util/contextKey.js'
import { reply } from './reply.js'
import { textMessage } from '../presenter/text.js'
import { restaurantMessage } from '../presenter/flex.js'

function parsePostback (value) {
  return Object.fromEntries(new URLSearchParams(value || '').entries())
}

export function createPostbackController ({
  lineClient,
  exploreService,
  restaurantListService,
  selectionService
}) {
  return async function postbackController (event) {
    const data = parsePostback(event.postback?.data)
    const actorUserId = getActorUserId(event.source)
    const { contextKey, contextType } = getContext(event.source)
    const input = {
      actorUserId,
      contextKey,
      contextType,
      stateId: data.sid
    }

    if (!data.sid) {
      return reply(lineClient, event.replyToken, textMessage('操作資料不完整，請重新操作。'))
    }

    if (data.action === 'explore_more') {
      const result = await exploreService.nextPage(input)
      const response = result.ok
        ? restaurantMessage({
          title: `更多餐廳（${result.radius} 公尺）`,
          places: result.places,
          moreStateId: result.moreStateId
        })
        : textMessage(result.text)
      return reply(lineClient, event.replyToken, response)
    }

    if (data.action === 'add') {
      const result = await restaurantListService.addFromState(input)
      return reply(lineClient, event.replyToken, textMessage(result.text))
    }

    if (data.action === 'remove') {
      const result = await restaurantListService.removeFromState(input)
      return reply(lineClient, event.replyToken, textMessage(result.text))
    }

    if (data.action === 'choose') {
      const result = await selectionService.chooseFromState(input)
      return reply(lineClient, event.replyToken, textMessage(result.text))
    }

    return reply(lineClient, event.replyToken, textMessage('操作無效或已過期，請重新操作。'))
  }
}
