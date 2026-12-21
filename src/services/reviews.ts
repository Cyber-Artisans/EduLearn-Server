import type { Types } from 'mongoose'
import { Course } from '../models/Course'
import { Review } from '../models/Review'

/** Round to one decimal place, the precision Course.rating is stored/displayed at. */
export function roundRating(value: number): number {
  return Math.round(value * 10) / 10
}

/**
 * Recompute a course's rating/ratingCount from its Review documents.
 * Returns the summary so callers can reuse it without another query.
 */
export async function recomputeCourseRating(
  courseId: Types.ObjectId,
): Promise<{ average: number; count: number }> {
  const [row] = await Review.aggregate<{ average: number; count: number }>([
    { $match: { courseId } },
    { $group: { _id: null, average: { $avg: '$rating' }, count: { $sum: 1 } } },
  ])
  const average = row ? roundRating(row.average) : 0
  const count = row?.count ?? 0
  await Course.updateOne({ _id: courseId }, { rating: average, ratingCount: count })
  return { average, count }
}
