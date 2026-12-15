import { Schema, model, models } from 'mongoose'

const telegramBotStateSchema = new Schema({
  _id: { type: String, required: true },
  offset: { type: Number, required: true, min: 0, default: 0 },
}, { collection: 'telegram_bot_state', versionKey: false })

export const TelegramBotState = models.TelegramBotState || model('TelegramBotState', telegramBotStateSchema)
