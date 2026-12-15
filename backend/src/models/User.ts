import { Schema, model, models, type Model } from 'mongoose'

interface UserRecord {
  email: string
  passwordHash: string
  role: 'admin' | 'user'
  isInitialAdmin: boolean
}

const userSchema = new Schema<UserRecord>({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'user'], default: 'user', required: true },
  // Permanent marker for the one account allowed to win the initial bootstrap race.
  isInitialAdmin: { type: Boolean, default: false, select: false },
}, { timestamps: true, versionKey: false })

userSchema.index(
  { isInitialAdmin: 1 },
  {
    unique: true,
    partialFilterExpression: { isInitialAdmin: true },
    name: 'one_initial_admin',
  },
)

export const User = (models.User as Model<UserRecord> | undefined)
  ?? model<UserRecord>('User', userSchema)
