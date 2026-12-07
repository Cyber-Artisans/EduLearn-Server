import { Schema, model, type HydratedDocument, type Types } from 'mongoose'

export interface IQuizAttempt {
  userId: Types.ObjectId
  quizId: Types.ObjectId
  courseId: Types.ObjectId
  /** Chosen option per question; -1 = unanswered. */
  answers: number[]
  score: number
  passed: boolean
  createdAt: Date
}

const attemptSchema = new Schema<IQuizAttempt>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    quizId: { type: Schema.Types.ObjectId, ref: 'Quiz', required: true },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    answers: { type: [Number], default: [] },
    score: { type: Number, required: true, min: 0, max: 100 },
    passed: { type: Boolean, required: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

attemptSchema.index({ userId: 1, quizId: 1, createdAt: -1 })

export const QuizAttempt = model<IQuizAttempt>('QuizAttempt', attemptSchema)
export type QuizAttemptDoc = HydratedDocument<IQuizAttempt>

/** The attempt shape the frontend expects (matches src/types/quiz.ts). */
export function toPublicAttempt(attempt: QuizAttemptDoc) {
  return {
    id: attempt.id as string,
    quizId: attempt.quizId.toString(),
    userId: attempt.userId.toString(),
    answers: [...attempt.answers],
    score: attempt.score,
    passed: attempt.passed,
    attemptedAt: attempt.createdAt.toISOString(),
  }
}
