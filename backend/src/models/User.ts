import { Schema, model, models } from 'mongoose'

const userSchema = new Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ['admin', 'user'], default: 'admin', required: true },
}, { timestamps: true, versionKey: false })

export const User = models.User || model('User', userSchema)
