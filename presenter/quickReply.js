export function createQuickReply ({ moreStateId = null } = {}) {
  const items = [
    {
      type: 'action',
      action: { type: 'message', label: '探索 1500', text: '探索 1500' }
    },
    {
      type: 'action',
      action: { type: 'message', label: '隨機', text: '隨機' }
    },
    {
      type: 'action',
      action: { type: 'message', label: '我的餐廳', text: '我的餐廳' }
    },
    {
      type: 'action',
      action: { type: 'location', label: '傳送位置' }
    }
  ]

  if (moreStateId) {
    items.unshift({
      type: 'action',
      action: {
        type: 'postback',
        label: '再 10 間',
        data: `action=explore_more&sid=${encodeURIComponent(moreStateId)}`,
        displayText: '再 10 間'
      }
    })
  }

  return { items }
}
