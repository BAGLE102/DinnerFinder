import dotenv from 'dotenv'

dotenv.config({ quiet: true })

function required (env, name) {
  const value = env[name]?.trim()
  if (!value) throw new Error(`${name} is required`)
  return value
}

function positiveInteger (value, fallback, name) {
  if (value == null || value === '') return fallback
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive integer`)
  }
  return parsed
}

function booleanValue (value, fallback) {
  if (value == null || value === '') return fallback
  if (String(value).toLowerCase() === 'true') return true
  if (String(value).toLowerCase() === 'false') return false
  throw new Error('Boolean environment values must be true or false')
}

export function loadConfig (env = process.env) {
  return {
    app: {
      port: positiveInteger(env.PORT, 10000, 'PORT')
    },
    line: {
      channelAccessToken: required(env, 'LINE_CHANNEL_ACCESS_TOKEN'),
      channelSecret: required(env, 'LINE_CHANNEL_SECRET')
    },
    google: {
      apiKey: required(env, 'GOOGLE_MAPS_API_KEY'),
      timeoutMs: positiveInteger(env.GOOGLE_MAPS_TIMEOUT_MS, 8000, 'GOOGLE_MAPS_TIMEOUT_MS')
    },
    mongo: {
      uri: required(env, 'MONGODB_URI'),
      dbName: env.MONGODB_DB?.trim() || 'dinnerfinder'
    },
    features: {
      placesFallbackWhenEmpty: booleanValue(env.USE_PLACES_FALLBACK_WHEN_EMPTY, true)
    }
  }
}
