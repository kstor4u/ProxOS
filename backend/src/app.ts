import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import session from 'express-session'
import MongoStore from 'connect-mongo'
import { env } from './config/env.js'
import { apiRouter } from './routes/index.js'
import { errorHandler } from './middleware/error-handler.js'

export const app = express()
app.disable('x-powered-by')
app.set('trust proxy', env.NODE_ENV === 'production' ? 1 : false)
app.use(helmet())
app.use(cors({ origin: env.FRONTEND_ORIGIN, credentials: true }))
app.use(express.json({ limit: '1mb' }))
export const sessionMiddleware = session({
  name: 'proxos.sid',
  secret: env.SESSION_SECRET,
  store: MongoStore.create({ mongoUrl: env.MONGODB_URI, collectionName: 'sessions' }),
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: env.SESSION_MAX_AGE_MS,
    path: '/',
  },
})
app.use(sessionMiddleware)

// Reject cross-origin state-changing browser requests. SameSite cookies provide an additional layer.
app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.get('origin')
    if (!origin || origin !== env.FRONTEND_ORIGIN) {
      res.status(403).json({ error: 'Origine de requête non autorisée.' })
      return
    }
  }
  next()
})

app.use('/api', apiRouter)
app.use(errorHandler)
