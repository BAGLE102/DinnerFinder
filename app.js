import express from 'express'
import { middleware as lineMiddleware } from '@line/bot-sdk'

export function createApp ({ channelSecret, eventHandler, logger = console }) {
  if (!channelSecret) throw new Error('LINE channel secret is required')
  if (typeof eventHandler !== 'function') throw new Error('eventHandler must be a function')

  const app = express()

  app.get('/', (_req, res) => res.status(200).send('OK'))
  app.get('/health', (_req, res) => res.status(200).json({ ok: true }))

  app.post('/webhook', lineMiddleware({ channelSecret }), async (req, res) => {
    try {
      const events = Array.isArray(req.body?.events) ? req.body.events : []
      await Promise.all(events.map(eventHandler))
      res.sendStatus(200)
    } catch (error) {
      logger.error?.('[Webhook] Event processing failed', {
        name: error?.name,
        message: error?.message
      })
      res.status(500).json({ ok: false })
    }
  })

  app.use((error, _req, res, next) => {
    if (error?.name === 'SignatureValidationFailed') {
      return res.status(401).json({ ok: false, code: 'INVALID_SIGNATURE' })
    }
    if (res.headersSent) return next(error)

    logger.error?.('[HTTP] Request failed', {
      name: error?.name,
      message: error?.message
    })
    return res.status(500).json({ ok: false })
  })

  return app
}
