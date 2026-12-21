import type { Types } from 'mongoose'
import { Course } from '../models/Course'
import { Module, type ILesson } from '../models/Module'
import type { UserDoc } from '../models/User'

/** True for the course's own instructor and for admins. */
export function isCourseOwner(
  user: UserDoc | undefined,
  course: { instructorId: Types.ObjectId },
): boolean {
  if (!user) return false
  if (user.role === 'admin') return true
  return Boolean(user.instructorId && user.instructorId.equals(course.instructorId))
}

/**
 * Decides which lessons a viewer can watch and download from:
 * the course's instructor (and admins), students enrolled in the course,
 * and anyone - even guests - for free-preview lessons.
 */
export function makeLessonAccess(
  user: UserDoc | undefined,
  course: { instructorId: Types.ObjectId },
  isEnrolled: boolean,
): (lesson: ILesson) => boolean {
  const owner = isCourseOwner(user, course)
  return (lesson) => owner || isEnrolled || lesson.isPreview
}

/** Recomputes a course's lesson count and total hours from its saved modules. */
export async function recalcCourseTotals(courseId: Types.ObjectId): Promise<void> {
  const modules = await Module.find({ courseId })
  let minutes = 0
  let lessonCount = 0
  for (const mod of modules) {
    for (const lesson of mod.lessons) {
      minutes += lesson.durationMinutes
      lessonCount += 1
    }
  }
  await Course.updateOne(
    { _id: courseId },
    {
      lessonCount,
      // Two decimals, not one: seeded placeholder previews total only a few
      // minutes (12 lessons x 0.2 min = 0.04 h), which one-decimal rounding
      // would report as 0 hours and contradict the lesson durations.
      durationHours: Math.round((minutes / 60) * 100) / 100,
    },
  )
}
