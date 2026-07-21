import { getActorUserId } from '../util/contextKey.js'
import { reply } from './reply.js'
import { helpMessage } from '../presenter/text.js'

export function createFollowController ({ lineClient, locationService }) {
  return async function followController (event) {
    const actorUserId = getActorUserId(event.source)
    await locationService.ensureUser({ actorUserId })
    return reply(
      lineClient,
      event.replyToken,
      helpMessage('歡迎使用 DinnerFinder！先傳送位置，就可以開始探索附近餐廳。')
    )
  }
}
