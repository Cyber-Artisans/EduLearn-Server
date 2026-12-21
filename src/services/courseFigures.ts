import type { Types } from 'mongoose'
import { Course } from '../models/Course'
import { Enrollment } from '../models/Enrollment'
import { Review } from '../models/Review'
import { roundRating } from './reviews'

/**
 * Course figures (`students`, `rating`, `ratingCount`) are stored on the
 * Course document for cheap listing/sorting, but they must always reflect
 * real Enrollment and Review documents. Older seed data wrote inflated
 * marketing numbers into these fields, so they are recomputed from the
 * source collections on startup (and after seeding) instead of trusted.
 */
export async function recomputeAllCourseFigures(): Promise<number> {
  const [enrollmentRows, reviewRows, courses] = await Promise.all([
    Enrollment.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $group: { _id: '$courseId', count: { $sum: 1 } } },
    ]),
    Review.aggregate<{ _id: Types.ObjectId; average: number; count: number }>([
      {
        $group: {
          _id: '$courseId',
          average: { $avg: '$rating' },
          count: { $sum: 1 },
        },
      },
    ]),
    Course.find({}, { _id: 1 }).lean(),
  ])

  const studentsByCourse = new Map(enrollmentRows.map((r) => [r._id.toString(), r.count]))
  const ratingByCourse = new Map(reviewRows.map((r) => [r._id.toString(), r]))

  if (courses.length === 0) return 0

  await Course.bulkWrite(
    courses.map((course) => {
      const key = course._id.toString()
      const rating = ratingByCourse.get(key)
      return {
        updateOne: {
          filter: { _id: course._id },
          update: {
            $set: {
              students: studentsByCourse.get(key) ?? 0,
              rating: rating ? roundRating(rating.average) : 0,
              ratingCount: rating?.count ?? 0,
            },
          },
        },
      }
    }),
  )

  return courses.length
}
