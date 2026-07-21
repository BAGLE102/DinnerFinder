import { DEFAULT_RADIUS } from '../service/radius.js'

function prefixedArgument (text, pattern) {
  const match = text.match(pattern)
  return match ? match[1]?.trim() || '' : null
}

export function parseCommand (input) {
  const text = String(input || '').trim()
  const lower = text.toLocaleLowerCase('en-US')

  if (!text) return { name: 'help' }
  if (['說明', 'help'].includes(lower) || text === '說明') return { name: 'help' }
  if (['我的餐廳', 'get'].includes(lower) || text === '我的餐廳') return { name: 'list' }
  if (['更新所在地', '更新位置', 'updatelocation'].includes(lower) || ['更新所在地', '更新位置'].includes(text)) {
    return { name: 'request_location' }
  }

  const explore = text.match(/^(?:探索|explore)(?:\s+(\d+))?$/i)
  if (explore) return { name: 'explore', radius: explore[1] ? Number(explore[1]) : DEFAULT_RADIUS }
  if (text.startsWith('探索') || /^explore\b/i.test(text)) return { name: 'invalid_radius' }

  const random = text.match(/^(?:隨機|random)(?:\s+(\d+))?$/i)
  if (random) return { name: 'random', radius: random[1] ? Number(random[1]) : DEFAULT_RADIUS }
  if (text.startsWith('隨機') || /^random\b/i.test(text)) return { name: 'invalid_radius' }

  const add = prefixedArgument(text, /^(?:新增|add)\s+(.+)$/i)
  if (add !== null) return { name: 'add', argument: add }
  if (/^(?:新增|add)$/i.test(text)) return { name: 'add', argument: '' }

  const remove = prefixedArgument(text, /^(?:移除|remove)\s+(.+)$/i)
  if (remove !== null) return { name: 'remove', argument: remove }
  if (/^(?:移除|remove)$/i.test(text)) return { name: 'remove', argument: '' }

  const choose = prefixedArgument(text, /^(?:選擇|choose)\s+(.+)$/i)
  if (choose !== null) return { name: 'choose', argument: choose }
  if (/^(?:選擇|choose)$/i.test(text)) return { name: 'choose', argument: '' }

  return { name: 'unknown', input: text }
}
