import type { RequestHandler } from 'express'
import { Instructor, toPublicInstructor } from '../models/Instructor'
import { ApiError } from '../utils/ApiError'
import { isObjectId } from '../utils/ids'
import { loadInstructorStats } from '../services/instructorProfile'

/** Instructors who have at least one published course, biggest audience first. */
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

export const getInstructor: RequestHandler = async (req, res) => {
  const id = String(req.params.id)
  if (!isObjectId(id)) throw new ApiError(404, 'Instructor not found.')

  const [instructor, stats] = await Promise.all([
    Instructor.findById(id),
    loadInstructorStats(),
  ])
  if (!instructor) throw new ApiError(404, 'Instructor not found.')

  res.json({
    success: true,
    data: { instructor: toPublicInstructor(instructor, stats.get(instructor.id)) },
  })
}
