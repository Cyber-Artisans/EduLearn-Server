import { Schema, model, type HydratedDocument, type Types } from 'mongoose'
import { defaultAvatar, type IUser } from './User'

export interface IReview {
  courseId: Types.ObjectId
  userId: Types.ObjectId
  rating: number
  title: string
  body: string
  helpfulCount: number
  createdAt: Date
  updatedAt: Date
}

const reviewSchema = new Schema<IReview>(
  {
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    helpfulCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
)

// One review per student per course; posting again updates the existing review.
reviewSchema.index({ courseId: 1, userId: 1 }, { unique: true })
reviewSchema.index({ courseId: 1, helpfulCount: -1, createdAt: -1 })
reviewSchema.index({ rating: -1, helpfulCount: -1, createdAt: -1 })

export const Review = model<IReview>('Review', reviewSchema)
export type ReviewDoc = HydratedDocument<IReview>

/** The review shape the frontend expects; `author` is the populated reviewer. */
type ReviewLike = Pick<IReview, 'rating' | 'title' | 'body' | 'helpfulCount' | 'createdAt'> & {
  id?: string
  courseId: { toString(): string }
}

export function toPublicReview(
  review: ReviewLike,
  author?: Pick<IUser, 'name' | 'avatar' | 'email'> | null,
  /** Pass when courseId is populated, so the id is used instead of the document. */
  courseIdOverride?: string,
) {
  return {
    id: review.id as string,
    courseId: courseIdOverride ?? review.courseId.toString(),
    userName: author?.name ?? 'EduLearn student',
    userAvatar: author?.avatar || (author ? defaultAvatar(author.email) : ''),
    rating: review.rating,
    title: review.title,
    body: review.body,
    helpfulCount: review.helpfulCount,
    createdAt: review.createdAt.toISOString(),
  }
}
