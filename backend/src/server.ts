import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { app, sessionMiddleware } from './app.js'
import { env } from './config/env.js'
import { connectDatabase } from './config/database.js'
import { getSocketUserId, hasActiveSocketUser } from './socket/auth.js'
import { User } from './models/User.js'

const httpServer = createServer(app)
const io = new Server(httpServer, {
  cors: { origin: env.FRONTEND_ORIGIN, credentials: true },
  allowRequest: (request, callback) => {
    callback(null, request.headers.origin === env.FRONTEND_ORIGIN)
  },
})

// Reuse the exact Express session middleware and MongoDB session store.
io.engine.use(sessionMiddleware)

// Authenticate every Socket.IO namespace connection before it is accepted.
io.use(async (socket, next) => {
  const request = socket.request as typeof socket.request & {
    session?: { userId?: string }
  }
  const userId = getSocketUserId(request.session)
  if (!userId) {
    next(new Error('Authentification requise.'))
    return
  }

  try {
    if (!await hasActiveSocketUser(userId, (id) => User.exists({ _id: id }))) {
      next(new Error('Session invalide.'))
      return
    }
    socket.data.userId = userId
    next()
  } catch {
    next(new Error('Authentification indisponible.'))
  }
})

io.on('connection', (socket) => {
  const userId = socket.data.userId as string
  // Re-check account existence before processing every client event. This revokes
  // already-open sockets after an account is deleted.
  socket.use(async (_packet, next) => {
    try {
      if (!await hasActiveSocketUser(userId, (id) => User.exists({ _id: id }))) {
        socket.disconnect(true)
        next(new Error('Session invalide.'))
        return
      }
      next()
    } catch {
      next(new Error('Authentification indisponible.'))
    }
  })
  // Private room: future user-scoped events must target this room, never io.emit().
  socket.join(`user:${userId}`)
  socket.emit('system:ready', { connected: true })
})

connectDatabase()
  .then(() => {
    httpServer.listen(env.PORT, () => {
      console.log(`ProxOS API listening on port ${env.PORT}`)
    })
  })
  .catch((error: unknown) => {
    console.error('Unable to connect to MongoDB. API startup aborted.', error)
    process.exit(1)
  })
