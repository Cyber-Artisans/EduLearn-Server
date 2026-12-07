import type { Types } from 'mongoose'
import type { EnrollmentDoc } from '../models/Enrollment'
import { Module } from '../models/Module'
import { computeProgress } from './progress'

/** Every lesson id of each course, in teaching order. Key = course id. */
export async function loadLessonIds(
  courseIds: Types.ObjectId[],
): Promise<Map<string, string[]>> {
  const modules = await Module.find({ courseId: { $in: courseIds } }).sort({
    order: 1,
  })

  const byCourse = new Map<string, string[]>()
  for (const mod of modules) {
    const key = mod.courseId.toString()
    const list = byCourse.get(key) ?? []
    for (const lesson of mod.lessons) list.push(lesson._id.toString())
    byCourse.set(key, list)
  }
  return byCourse
}

/** The enrollment shape the frontend expects (matches src/types/enrollment.ts). */
export function toPublicEnrollment(enrollment: EnrollmentDoc, lessonIds: string[]) {
  const { completed, percent } = computeProgress(
    enrollment.completedLessonIds.map((id) => id.toString()),
    lessonIds,
  )
  const last = enrollment.lastLessonId?.toString()

  return {
    id: enrollment.id as string,
    userId: enrollment.userId.toString(),
    courseId: enrollment.courseId.toString(),
    enrolledAt: enrollment.createdAt.toISOString(),
    progressPercent: percent,
    completedLessonIds: completed,
    ...(last !== undefined && lessonIds.includes(last) ? { lastLessonId: last } : {}),
    ...(enrollment.completedAt
      ? { completedAt: enrollment.completedAt.toISOString() }
      : {}),
  }
}
