import { getActorUserId, getContext } from '../util/contextKey.js'
import { parseCommand } from './command.js'
import { reply } from './reply.js'
import { helpMessage, textMessage } from '../presenter/text.js'
import { restaurantMessage } from '../presenter/flex.js'

export function createMessageController ({
  lineClient,
  locationService,
  exploreService,
  restaurantListService,
  randomService,
  selectionService
}) {
  return async function messageController (event) {
    const replyToken = event.replyToken
    const actorUserId = getActorUserId(event.source)
    const { contextKey, contextType } = getContext(event.source)
    const message = event.message

    if (message?.type === 'location') {
      const result = await locationService.update({
        actorUserId,
        latitude: message.latitude,
        longitude: message.longitude,
        address: message.address || ''
      })
      return reply(
        lineClient,
        replyToken,
        textMessage(result.ok
          ? '位置更新成功！現在可以使用「探索 1500」尋找附近餐廳。'
          : result.text)
      )
    }

    if (message?.type !== 'text') return null

    const command = parseCommand(message.text)

    if (command.name === 'explore') {
      const result = await exploreService.explore({
        actorUserId,
        contextKey,
        radius: command.radius
      })
      const response = result.ok
        ? restaurantMessage({
          title: `附近餐廳（${result.radius} 公尺）`,
          places: result.places,
          moreStateId: result.moreStateId
        })
        : textMessage(result.text)
      return reply(lineClient, replyToken, response)
    }

    if (command.name === 'random') {
      const result = await randomService.chooseRandom({
        actorUserId,
        contextKey,
        radius: command.radius
      })
      const response = result.ok
        ? restaurantMessage({
          title: `今天就吃：${result.place.name}`,
          places: [result.place],
          single: true
        })
        : textMessage(result.text)
      return reply(lineClient, replyToken, response)
    }

    if (command.name === 'list') {
      const result = await restaurantListService.list({ actorUserId, contextKey, limit: 10 })
      const response = result.places.length
        ? restaurantMessage({ title: `我的餐廳（${result.places.length}）`, places: result.places })
        : textMessage('清單目前是空的，可以先探索或手動新增餐廳。')
      return reply(lineClient, replyToken, response)
    }

    if (command.name === 'add') {
      const result = await restaurantListService.addManual({
        actorUserId,
        contextKey,
        contextType,
        name: command.argument
      })
      return reply(lineClient, replyToken, textMessage(result.text))
    }

    if (command.name === 'remove') {
      const result = await restaurantListService.removeByName({
        contextKey,
        name: command.argument
      })
      return reply(lineClient, replyToken, textMessage(result.text))
    }

    if (command.name === 'choose') {
      const result = await selectionService.chooseByName({
        contextKey,
        name: command.argument
      })
      return reply(lineClient, replyToken, textMessage(result.text))
    }

    if (command.name === 'request_location') {
      return reply(lineClient, replyToken, textMessage('請點選下方「傳送位置」，或從 LINE 的「＋」分享位置資訊。'))
    }

    if (command.name === 'invalid_radius') {
      return reply(lineClient, replyToken, textMessage('請輸入正確半徑，例如「探索 1500」或「隨機 3000」。'))
    }

    if (command.name === 'unknown') {
      return reply(lineClient, replyToken, helpMessage(`無法識別指令：「${command.input}」`))
    }

    return reply(lineClient, replyToken, helpMessage())
  }
}
