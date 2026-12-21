import type { RequestHandler } from 'express'
import { Types } from 'mongoose'
import { currentUser } from '../middleware/auth'
import { Course, toPublicCourse } from '../models/Course'
import { ApiError } from '../utils/ApiError'
import { isObjectId } from '../utils/ids'
import { wishlistSyncSchema } from '../validators/review.validators'

function wishlistIds(req: Parameters<RequestHandler>[0]): string[] {
  return (currentUser(req).wishlistCourseIds ?? []).map((id) => id.toString())
}

/** GET /api/users/me/wishlist — ids plus the courses themselves (deleted ones skipped). */
export const getWishlist: RequestHandler = async (req, res) => {
  const ids = wishlistIds(req)
  // Drafts stay saved but hidden until the course is published again.
  const courses = await Course.find({ _id: { $in: ids }, status: 'published' })
  const byId = new Map(courses.map((c) => [c.id as string, c]))
  // Keep the order the student saved them in; drop ids whose course is gone.
  const existing = ids.filter((id) => byId.has(id))

  res.json({
    success: true,
    data: {
      courseIds: existing,
      courses: existing.map((id) => toPublicCourse(byId.get(id)!)),
    },
  })
}

/** PUT /api/users/me/wishlist/:courseId — add one course (idempotent). */
export const addToWishlist: RequestHandler = async (req, res) => {
  const courseId = String(req.params.courseId)
  if (
    !isObjectId(courseId) ||
    !(await Course.exists({ _id: courseId, status: 'published' }))
  ) {
    throw new ApiError(404, 'Course not found.')
  }

  const user = currentUser(req)
  user.wishlistCourseIds ??= []
  if (!user.wishlistCourseIds.some((id) => id.toString() === courseId)) {
    user.wishlistCourseIds.push(new Types.ObjectId(courseId))
    await user.save()
  }

  res.json({ success: true, data: { courseIds: wishlistIds(req) } })
}

/** DELETE /api/users/me/wishlist/:courseId — remove one course (idempotent). */
export const removeFromWishlist: RequestHandler = async (req, res) => {
  const courseId = String(req.params.courseId)
  const user = currentUser(req)
  const before = user.wishlistCourseIds?.length ?? 0
  user.wishlistCourseIds = (user.wishlistCourseIds ?? []).filter(
    (id) => id.toString() !== courseId,
  )
  if (user.wishlistCourseIds.length !== before) await user.save()

  res.json({ success: true, data: { courseIds: wishlistIds(req) } })
}

/**
 * POST /api/users/me/wishlist/sync — merge ids saved locally (e.g. as a guest)
 * into the account wishlist. Unknown/invalid ids are ignored.
 */
export const syncWishlist: RequestHandler = async (req, res) => {
  const { courseIds } = wishlistSyncSchema.parse(req.body)
  const candidates = [...new Set(courseIds.filter(isObjectId))]
  const existing = await Course.find({
    _id: { $in: candidates },
    status: 'published',
  }).select('_id')
  const valid = new Set(existing.map((c) => c.id as string))

  const user = currentUser(req)
  user.wishlistCourseIds ??= []
  const saved = new Set(user.wishlistCourseIds.map((id) => id.toString()))
  for (const id of candidates) {
    if (valid.has(id) && !saved.has(id)) {
      user.wishlistCourseIds.push(new Types.ObjectId(id))
      saved.add(id)
    }
  }
  await user.save()

  res.json({ success: true, data: { courseIds: wishlistIds(req) } })
}
