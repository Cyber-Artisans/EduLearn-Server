import { Schema, model, type HydratedDocument, type Types } from 'mongoose'

export const ROLES = ['student', 'instructor', 'admin'] as const
export type Role = (typeof ROLES)[number]

export interface IUser {
  name: string
  email: string
  password: string
  avatar: string
  role: Role
  bio: string
  /** Set for instructors once their Instructor profile exists (added in a later step). */
  instructorId?: Types.ObjectId
  /** Courses the student saved for later (see wishlist endpoints). */
  wishlistCourseIds: Types.ObjectId[]
  /** SHA-256 hash of the current password-reset token (never the raw token). */
  passwordResetTokenHash?: string
  passwordResetExpiresAt?: Date
  /** Bumped on password reset/change so previously issued JWTs stop working. */
  tokenVersion: number
  createdAt: Date
  updatedAt: Date
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    // Never returned by queries unless explicitly requested with .select('+password')
    password: { type: String, required: true, select: false },
    avatar: { type: String, default: '' },
    role: { type: String, enum: ROLES, default: 'student' },
    bio: { type: String, default: '', maxlength: 500 },
    instructorId: { type: Schema.Types.ObjectId, ref: 'Instructor' },
    wishlistCourseIds: { type: [Schema.Types.ObjectId], ref: 'Course', default: [] },
    // Reset-token fields are never returned unless explicitly selected.
    passwordResetTokenHash: { type: String, select: false },
    passwordResetExpiresAt: { type: Date, select: false },
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
)

export const User = model<IUser>('User', userSchema)
export type UserDoc = HydratedDocument<IUser>

export function defaultAvatar(email: string): string {
  return `https://i.pravatar.cc/200?u=${encodeURIComponent(email)}`
}

/** The user shape the frontend expects (matches src/types/user.ts). */
export function toPublicUser(user: UserDoc) {
  return {
    id: user.id as string,
    name: user.name,
    email: user.email,
    avatar: user.avatar || defaultAvatar(user.email),
    role: user.role,
    bio: user.bio,
    joinedAt: user.createdAt.toISOString().slice(0, 10),
    ...(user.instructorId && { instructorId: user.instructorId.toString() }),
  }
}
