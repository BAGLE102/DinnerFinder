import { createApp } from './app.js'
import { loadConfig } from './config/env.js'
import { createLineClient } from './config/line.js'
import { connectMongo } from './config/mongo.js'
import { createEventHandler } from './controller/index.js'
import { createMessageController } from './controller/message.js'
import { createPostbackController } from './controller/postback.js'
import { createFollowController } from './controller/follow.js'
import { createGooglePlacesClient } from './integration/googlePlaces.js'
import { createUserRepository } from './repository/userRepository.js'
import { createRestaurantRepository } from './repository/restaurantRepository.js'
import { createPostbackStateRepository } from './repository/postbackStateRepository.js'
import { createPlaceCacheRepository } from './repository/placeCacheRepository.js'
import { createLocationService } from './service/locationService.js'
import { createExploreService } from './service/exploreService.js'
import { createRestaurantListService } from './service/restaurantListService.js'
import { createRandomService } from './service/randomService.js'
import { createSelectionService } from './service/selectionService.js'

async function start () {
  const config = loadConfig()
  const mongo = await connectMongo(config.mongo)
  const lineClient = createLineClient(config.line)
  const googlePlaces = createGooglePlacesClient({
    apiKey: config.google.apiKey,
    timeoutMs: config.google.timeoutMs
  })

  const userRepository = createUserRepository(mongo.db)
  const restaurantRepository = createRestaurantRepository(mongo.db)
  const postbackStateRepository = createPostbackStateRepository(mongo.db)
  const placeCacheRepository = createPlaceCacheRepository(mongo.db)

  const locationService = createLocationService({ userRepository })
  const exploreService = createExploreService({
    userRepository,
    postbackStateRepository,
    placeCacheRepository,
    googlePlaces
  })
  const restaurantListService = createRestaurantListService({
    restaurantRepository,
    postbackStateRepository,
    googlePlaces
  })
  const randomService = createRandomService({
    userRepository,
    restaurantRepository,
    postbackStateRepository,
    googlePlaces,
    placesFallbackWhenEmpty: config.features.placesFallbackWhenEmpty
  })
  const selectionService = createSelectionService({
    restaurantRepository,
    postbackStateRepository
  })

  const messageController = createMessageController({
    lineClient,
    locationService,
    exploreService,
    restaurantListService,
    randomService,
    selectionService
  })
  const postbackController = createPostbackController({
    lineClient,
    exploreService,
    restaurantListService,
    selectionService
  })
  const followController = createFollowController({ lineClient, locationService })
  const eventHandler = createEventHandler({
    messageController,
    postbackController,
    followController
  })

  const app = createApp({
    channelSecret: config.line.channelSecret,
    eventHandler
  })
  const server = app.listen(config.app.port, () => {
    console.info(`[DinnerFinder] Listening on port ${config.app.port}`)
  })

  let shuttingDown = false
  async function shutdown (signal) {
    if (shuttingDown) return
    shuttingDown = true
    console.info(`[DinnerFinder] Received ${signal}, shutting down`)

    await new Promise((resolve, reject) => {
      server.close(error => error ? reject(error) : resolve())
    })
    await mongo.close()
  }

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      shutdown(signal)
        .then(() => { process.exitCode = 0 })
        .catch(error => {
          console.error('[DinnerFinder] Shutdown failed', error)
          process.exitCode = 1
        })
    })
  }
}

start().catch(error => {
  console.error('[DinnerFinder] Startup failed', {
    name: error?.name,
    message: error?.message
  })
  process.exitCode = 1
})
