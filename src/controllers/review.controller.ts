import type { RequestHandler } from 'express'
import { currentUser } from '../middleware/auth'
import { Course, type CourseDoc } from '../models/Course'
import { Enrollment } from '../models/Enrollment'
import { Review, toPublicReview } from '../models/Review'
import { User, type IUser } from '../models/User'
import { isCourseOwner } from '../services/curriculum'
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

/** GET /api/courses/:idOrSlug/reviews — public for published courses. */
export const listCourseReviews: RequestHandler = async (req, res) => {
  const course = await findCourse(String(req.params.idOrSlug))
  // Draft reviews are private to the owner, like the draft course itself.
  if (course.status !== 'published' && !isCourseOwner(req.user, course)) {
    throw new ApiError(404, 'Course not found.')
  }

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

  if (course.status !== 'published') {
    throw new ApiError(403, 'This course is not published, so it cannot be reviewed yet.')
  }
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

/** Case/whitespace-insensitive key for comparing review text and names. */
function normalizeForDedupe(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ')
}

/**
 * GET /api/reviews/featured?limit=6 — public, best reviews across all courses.
 *
 * Seeded reviews reuse a handful of text templates and reviewer accounts
 * across courses, so a plain top-`limit` query shows the same words (and
 * names) several times on the homepage. Instead, scan a larger candidate
 * pool in best-first order and pick reviews whose body, title, and reviewer
 * name are all distinct, backfilling from further down the pool to reach
 * `limit`. If distinct names run out before distinct texts do, a second pass
 * allows a repeated name rather than a repeated text; a body is never shown
 * twice, so fewer than `limit` reviews are returned when the data has fewer
 * distinct texts than that.
 */
export const listFeaturedReviews: RequestHandler = async (req, res) => {
  const requested = Number(req.query.limit)
  const limit = Number.isFinite(requested)
    ? Math.min(12, Math.max(1, Math.trunc(requested)))
    : 6

  // Enough headroom to backfill past duplicated seed templates without
  // scanning an unbounded collection on every homepage load.
  const poolSize = Math.min(500, Math.max(limit * 30, 120))
  const candidates = await Review.find()
    .sort({ rating: -1, helpfulCount: -1, createdAt: -1 })
    .limit(poolSize)
    .lean()

  // Look authors/courses up manually (instead of populate) so a deleted
  // author/course does not erase the review's userId/courseId.
  const [authors, courses] = await Promise.all([
    User.find(
      { _id: { $in: [...new Set(candidates.map((r) => r.userId.toString()))] } },
      { name: 1, avatar: 1, email: 1 },
    ).lean(),
    // Featured reviews only ever point at published courses.
    Course.find(
      {
        _id: { $in: [...new Set(candidates.map((r) => r.courseId.toString()))] },
        status: 'published',
      },
      { title: 1, slug: 1 },
    ).lean(),
  ])
  const authorById = new Map(authors.map((a) => [a._id.toString(), a]))
  const courseById = new Map(courses.map((c) => [c._id.toString(), c]))

  type Candidate = (typeof candidates)[number] & {
    author?: Author
    course: { title: string; slug: string }
    bodyKey: string
    titleKey: string
    nameKey: string
  }
  const pool: Candidate[] = []
  for (const review of candidates) {
    const course = courseById.get(review.courseId.toString())
    // Skip reviews whose course has been deleted.
    if (!course) continue
    const author = authorById.get(review.userId.toString())
    pool.push({
      ...review,
      author,
      course,
      bodyKey: normalizeForDedupe(review.body),
      titleKey: normalizeForDedupe(review.title),
      nameKey: normalizeForDedupe(author?.name ?? 'EduLearn student'),
    })
  }

  const selected: Candidate[] = []
  const selectedIds = new Set<string>()
  const seenBodies = new Set<string>()
  const seenTitles = new Set<string>()
  const seenNames = new Set<string>()

  const take = (candidate: Candidate) => {
    selected.push(candidate)
    selectedIds.add(candidate._id.toString())
    seenBodies.add(candidate.bodyKey)
    seenTitles.add(candidate.titleKey)
    seenNames.add(candidate.nameKey)
  }

  // Pass 1: distinct body, title, and reviewer name.
  for (const candidate of pool) {
    if (selected.length >= limit) break
    if (
      seenBodies.has(candidate.bodyKey) ||
      seenTitles.has(candidate.titleKey) ||
      seenNames.has(candidate.nameKey)
    ) {
      continue
    }
    take(candidate)
  }
  // Pass 2 (only if names/titles ran out first): distinct body still required.
  for (const candidate of pool) {
    if (selected.length >= limit) break
    if (selectedIds.has(candidate._id.toString()) || seenBodies.has(candidate.bodyKey)) {
      continue
    }
    take(candidate)
  }

  res.json({
    success: true,
    data: {
      reviews: selected.map((r) => ({
        ...toPublicReview({ ...r, id: r._id.toString() }, r.author ?? null),
        courseTitle: r.course.title,
        courseSlug: r.course.slug,
      })),
    },
  })
}
