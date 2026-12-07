import { Schema, model, type HydratedDocument, type Types } from 'mongoose'

export interface IEnrollment {
  userId: Types.ObjectId
  courseId: Types.ObjectId
  completedLessonIds: Types.ObjectId[]
  lastLessonId?: Types.ObjectId
  /** Set the first time the student finishes every lesson. */
  completedAt?: Date
  createdAt: Date
  updatedAt: Date
}

const enrollmentSchema = new Schema<IEnrollment>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    completedLessonIds: { type: [Schema.Types.ObjectId], default: [] },
    lastLessonId: { type: Schema.Types.ObjectId },
    completedAt: { type: Date },
  },
  { timestamps: true },
)

// A student can enroll in a course only once.
enrollmentSchema.index({ userId: 1, courseId: 1 }, { unique: true })
enrollmentSchema.index({ courseId: 1 })

export const Enrollment = model<IEnrollment>('Enrollment', enrollmentSchema)
export type EnrollmentDoc = HydratedDocument<IEnrollment>
