export const DEFAULT_RADIUS = 1500
export const MIN_RADIUS = 100
export const MAX_RADIUS = 50000

export function validateRadius (value = DEFAULT_RADIUS) {
  const radius = Number(value)
  if (!Number.isInteger(radius) || radius < MIN_RADIUS || radius > MAX_RADIUS) {
    return {
      ok: false,
      code: 'INVALID_RADIUS',
      text: `搜尋半徑必須是 ${MIN_RADIUS} 到 ${MAX_RADIUS} 公尺的整數。`
    }
  }
  return { ok: true, radius }
}
