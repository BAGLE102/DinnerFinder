import { createQuickReply } from './quickReply.js'

export function textMessage (text, { quickReply = true } = {}) {
  return {
    type: 'text',
    text,
    ...(quickReply ? { quickReply: createQuickReply() } : {})
  }
}

export function helpMessage (prefix = '') {
  const help = [
    'DinnerFinder 指令：',
    '• 傳送位置',
    '• 探索 1500',
    '• 隨機',
    '• 我的餐廳',
    '• 新增 餐廳名稱',
    '• 移除 餐廳名稱',
    '• 選擇 餐廳名稱',
    '• 說明'
  ].join('\n')

  return textMessage(prefix ? `${prefix}\n\n${help}` : help)
}
