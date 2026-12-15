import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { app } from './app.js'
import { env } from './config/env.js'

const httpServer = createServer(app)
const io = new Server(httpServer, {
  cors: { origin: env.FRONTEND_ORIGIN, credentials: true },
})

io.on('connection', (socket) => {
  socket.emit('system:ready', { connected: true })
})

httpServer.listen(env.PORT, () => {
  console.log(`ProxOS API listening on port ${env.PORT}`)
})
