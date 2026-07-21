import crypto from 'node:crypto'

export function shortId (length = 12) {
  return crypto.randomBytes(Math.ceil(length * 0.75))
    .toString('base64url')
    .slice(0, length)
}
