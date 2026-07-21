import test from 'node:test'
import assert from 'node:assert/strict'
import { restaurantBubble, restaurantMessage } from '../presenter/flex.js'

const place = {
  placeId: 'p1',
  name: '測試餐廳',
  address: '測試地址',
  rating: 4.5,
  distanceMeters: 800,
  stateId: 'state1',
  isSaved: false
}

test('restaurantMessage never creates an empty carousel', () => {
  assert.equal(restaurantMessage({ title: '空', places: [] }).type, 'text')
})

test('restaurantBubble creates short server-state postbacks', () => {
  const bubble = restaurantBubble(place)
  assert.equal(bubble.footer.contents[0].action.data, 'action=choose&sid=state1')
  assert.equal(bubble.footer.contents[1].action.data, 'action=add&sid=state1')
})

test('saved restaurant displays a remove action', () => {
  const bubble = restaurantBubble({ ...place, isSaved: true })
  assert.equal(bubble.footer.contents[1].action.data, 'action=remove&sid=state1')
})

test('restaurantMessage limits a carousel to ten bubbles', () => {
  const places = Array.from({ length: 12 }, (_, index) => ({
    ...place,
    placeId: `p${index}`,
    name: `餐廳 ${index}`
  }))
  const message = restaurantMessage({ title: '餐廳', places })
  assert.equal(message.contents.contents.length, 10)
})
