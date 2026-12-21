import type { RequestHandler } from 'express'
import { Course, toPublicCourse } from '../models/Course'
import { Instructor, toPublicInstructor } from '../models/Instructor'
import { ApiError } from '../utils/ApiError'
import { isObjectId } from '../utils/ids'
import { loadInstructorStats } from '../services/instructorProfile'

/**
 * Instructors who have at least one published course, biggest audience first.
 * Aggregates (course count, students, rating) count published courses only,
 * so draft-only and zero-course instructors never appear publicly.
 */
export const listInstructors: RequestHandler = async (_req, res) => {
  const [instructors, stats] = await Promise.all([
    Instructor.find(),
    loadInstructorStats(),
  ])

  const list = instructors
    .filter((i) => (stats.get(i.id)?.courseCount ?? 0) > 0)
    .map((i) => toPublicInstructor(i, stats.get(i.id)))
    .sort((a, b) => b.studentCount - a.studentCount)

  res.json({ success: true, data: { instructors: list } })
}

/**
 * One instructor's public profile with their published courses.
 * Instructors without a published course are not public yet, so they 404
 * here just as they are absent from the list.
 */
export const getInstructor: RequestHandler = async (req, res) => {
  const id = String(req.params.id)
  if (!isObjectId(id)) throw new ApiError(404, 'Instructor not found.')

  const [instructor, stats] = await Promise.all([
    Instructor.findById(id),
    loadInstructorStats(),
  ])
  if (!instructor || (stats.get(instructor.id)?.courseCount ?? 0) === 0) {
    throw new ApiError(404, 'Instructor not found.')
  }

  const courses = await Course.find({
    instructorId: instructor._id,
    status: 'published',
  }).sort({ students: -1, createdAt: -1 })

  res.json({
    success: true,
    data: {
      instructor: toPublicInstructor(instructor, stats.get(instructor.id)),
      courses: courses.map(toPublicCourse),
    },
  })
}
