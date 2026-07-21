import { LineBotClient } from '@line/bot-sdk'

export function createLineClient ({ channelAccessToken }) {
  return LineBotClient.fromChannelAccessToken({ channelAccessToken })
}
