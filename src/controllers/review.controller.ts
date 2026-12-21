import type { RequestHandler } from 'express'
import { currentUser } from '../middleware/auth'
import { Course, type CourseDoc } from '../models/Course'
import { Enrollment } from '../models/Enrollment'
import { Review, toPublicReview } from '../models/Review'
import type { IUser } from '../models/User'
import { recomputeCourseRating, roundRating } from '../services/reviews'
import { ApiError } from '../utils/ApiError'
import { isObjectId } from '../utils/ids'
import { createReviewSchema } from '../validators/review.validators'

type Author = Pick<IUser, 'name' | 'avatar' | 'email'>

async function findCourse(idOrSlug: string): Promise<CourseDoc> {
  const course = isObjectId(idOrSlug)
    ? await Course.findById(idOrSlug)
    : await Course.findOne({ slug: idOrSlug })
  if (!course) throw new ApiError(404, 'Course not found.')
  return course
}

/** GET /api/courses/:idOrSlug/reviews — public. */
export const listCourseReviews: RequestHandler = async (req, res) => {
  const course = await findCourse(String(req.params.idOrSlug))

  const reviews = await Review.find({ courseId: course._id })
    .sort({ helpfulCount: -1, createdAt: -1 })
    .populate<{ userId: Author }>('userId', 'name avatar email')

  const count = reviews.length
  const average =
    count === 0 ? 0 : roundRating(reviews.reduce((sum, r) => sum + r.rating, 0) / count)

  res.json({
    success: true,
    data: {
      reviews: reviews.map((r) => toPublicReview(r, r.userId)),
      summary: { average, count },
    },
  })
}

/**
 * POST /api/courses/:idOrSlug/reviews — enrolled students only.
 * Posting again updates the student's existing review (200 instead of 201).
 */
export const upsertCourseReview: RequestHandler = async (req, res) => {
  const input = createReviewSchema.parse(req.body)
  const user = currentUser(req)
  const course = await findCourse(String(req.params.idOrSlug))

  const enrolled = await Enrollment.exists({ userId: user._id, courseId: course._id })
  if (!enrolled) {
    throw new ApiError(403, 'Enroll in this course before writing a review.')
  }

  const existing = await Review.findOne({ courseId: course._id, userId: user._id })
  let review
  if (existing) {
    existing.set(input)
    review = await existing.save()
  } else {
    review = await Review.create({ courseId: course._id, userId: user._id, ...input })
  }

  await recomputeCourseRating(course._id)

  res.status(existing ? 200 : 201).json({
    success: true,
    data: { review: toPublicReview(review, user) },
  })
}

/** GET /api/reviews/featured?limit=6 — public, best reviews across all courses. */
export const listFeaturedReviews: RequestHandler = async (req, res) => {
  const requested = Number(req.query.limit)
  const limit = Number.isFinite(requested)
    ? Math.min(12, Math.max(1, Math.trunc(requested)))
    : 6

  const reviews = await Review.find()
    .sort({ rating: -1, helpfulCount: -1, createdAt: -1 })
    .limit(limit)
    .populate<{ userId: Author }>('userId', 'name avatar email')
    .populate<{ courseId: { title: string; slug: string } }>('courseId', 'title slug')

  res.json({
    success: true,
    data: {
      reviews: reviews
        // Skip reviews whose course has been deleted.
        .filter((r) => r.courseId && typeof r.courseId === 'object' && 'title' in r.courseId)
        .map((r) => ({
          ...toPublicReview(r, r.userId, String((r.courseId as unknown as { _id: unknown })._id)),
          courseTitle: r.courseId.title,
          courseSlug: r.courseId.slug,
        })),
    },
  })
}
