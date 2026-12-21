import { Schema, model, type HydratedDocument, type Types } from 'mongoose'

export interface IInstructor {
  /** The login account behind this profile (seed instructors have none). */
  userId?: Types.ObjectId
  name: string
  avatar: string
  headline: string
  bio: string
  socials: { label: string; url: string }[]
  createdAt: Date
  updatedAt: Date
}

const socialSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
  },
  { _id: false },
)

const instructorSchema = new Schema<IInstructor>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', unique: true, sparse: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    avatar: { type: String, default: '' },
    headline: { type: String, default: 'Instructor', trim: true, maxlength: 120 },
    bio: { type: String, default: '', maxlength: 1000 },
    socials: { type: [socialSchema], default: [] },
  },
  { timestamps: true },
)

export const Instructor = model<IInstructor>('Instructor', instructorSchema)
export type InstructorDoc = HydratedDocument<IInstructor>

export interface InstructorStats {
  courseCount: number
  studentCount: number
  rating: number
  ratingCount: number
}

/** The instructor shape the frontend expects (matches src/types/instructor.ts). */
export function toPublicInstructor(
  doc: InstructorDoc,
  stats: InstructorStats = { courseCount: 0, studentCount: 0, rating: 0, ratingCount: 0 },
) {
  return {
    id: doc.id as string,
    name: doc.name,
    avatar: doc.avatar,
    headline: doc.headline,
    bio: doc.bio,
    courseCount: stats.courseCount,
    studentCount: stats.studentCount,
    rating: stats.rating,
    ratingCount: stats.ratingCount,
    ...(doc.socials.length > 0 && {
      socials: doc.socials.map((s) => ({ label: s.label, url: s.url })),
    }),
  }
}
