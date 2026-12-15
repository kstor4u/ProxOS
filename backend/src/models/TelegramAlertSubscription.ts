import { Schema, model, models } from 'mongoose'

const telegramAlertSubscriptionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, required: true, unique: true },
  telegramUserId: { type: Number, required: true, min: 1 },
  enabled: { type: Boolean, required: true, default: true },
  updatedAt: { type: Date, default: Date.now },
}, { collection: 'telegram_alert_subscriptions', versionKey: false })

export const TelegramAlertSubscription = models.TelegramAlertSubscription
  || model('TelegramAlertSubscription', telegramAlertSubscriptionSchema)
