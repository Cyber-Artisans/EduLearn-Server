import type { Request, RequestHandler } from 'express'
import { Types } from 'mongoose'
import { currentUser } from '../middleware/auth'
import { Course } from '../models/Course'
import { Enrollment, type EnrollmentDoc } from '../models/Enrollment'
import { User, defaultAvatar } from '../models/User'
import { issueCertificate } from '../services/certificate'
import { loadLessonIds, toPublicEnrollment } from '../services/enrollment'
import { ensureInstructorProfile } from '../services/instructorProfile'
import { computeProgress } from '../services/progress'
import { ApiError } from '../utils/ApiError'
import { isObjectId } from '../utils/ids'
import { enrollSchema, lastLessonSchema } from '../validators/enrollment.validators'

/** Safety cap for the instructor's student list. */
const MAX_INSTRUCTOR_ROWS = 5000

// ---------- helpers ----------

/** The logged-in student's enrollment for `:courseId`, plus that course's lesson ids. */
async function loadOwnEnrollment(
  req: Request,
): Promise<{ enrollment: EnrollmentDoc; lessonIds: string[] }> {
  const user = currentUser(req)
  const courseId = String(req.params.courseId)
  if (!isObjectId(courseId)) throw new ApiError(404, 'Course not found.')

  const enrollment = await Enrollment.findOne({ userId: user._id, courseId })
  if (!enrollment) throw new ApiError(403, 'Enroll in this course first.')

  const lessonIds = (await loadLessonIds([enrollment.courseId])).get(courseId) ?? []
  return { enrollment, lessonIds }
}

function assertLessonInCourse(lessonIds: string[], lessonId: string): void {
  if (!isObjectId(lessonId) || !lessonIds.includes(lessonId)) {
    throw new ApiError(404, 'Lesson not found in this course.')
  }
}

function respond(enrollment: EnrollmentDoc, lessonIds: string[]) {
  return { success: true, data: { enrollment: toPublicEnrollment(enrollment, lessonIds) } }
}

// ---------- student ----------

export const listMyEnrollments: RequestHandler = async (req, res) => {
  const user = currentUser(req)
  const enrollments = await Enrollment.find({ userId: user._id }).sort({ createdAt: -1 })
  const lessons = await loadLessonIds(enrollments.map((e) => e.courseId))

  res.json({
    success: true,
    data: {
      enrollments: enrollments.map((e) =>
        toPublicEnrollment(e, lessons.get(e.courseId.toString()) ?? []),
      ),
    },
  })
}

export const enroll: RequestHandler = async (req, res) => {
  const { courseId } = enrollSchema.parse(req.body)
  const user = currentUser(req)

  const course = await Course.findById(courseId)
  if (!course || course.status !== 'published') {
    throw new ApiError(404, 'Course not found.')
  }
  if (user.instructorId && user.instructorId.equals(course.instructorId)) {
    throw new ApiError(403, "You can't enroll in your own course.")
  }

  let created = false
  let enrollment = await Enrollment.findOne({ userId: user._id, courseId: course._id })
  if (!enrollment) {
    try {
      enrollment = await Enrollment.create({ userId: user._id, courseId: course._id })
      created = true
    } catch (err) {
      // A double-click can race past the check above; the unique index catches it.
      if ((err as { code?: number }).code !== 11000) throw err
      enrollment = await Enrollment.findOne({ userId: user._id, courseId: course._id })
    }
  }
  if (!enrollment) throw new ApiError(500, 'Could not enroll. Please try again.')

  if (created) await Course.updateOne({ _id: course._id }, { $inc: { students: 1 } })

  const lessons = await loadLessonIds([course._id])
  res.status(created ? 201 : 200).json(respond(enrollment, lessons.get(course.id) ?? []))
}

export const unenroll: RequestHandler = async (req, res) => {
  const user = currentUser(req)
  const courseId = String(req.params.courseId)
  if (!isObjectId(courseId)) throw new ApiError(404, 'Course not found.')

  const removed = await Enrollment.findOneAndDelete({ userId: user._id, courseId })
  if (removed) {
    await Course.updateOne(
      { _id: courseId, students: { $gt: 0 } },
      { $inc: { students: -1 } },
    )
  }

  res.json({ success: true, message: 'You have been unenrolled.' })
}

export const completeLesson: RequestHandler = async (req, res) => {
  const { enrollment, lessonIds } = await loadOwnEnrollment(req)
  const lessonId = String(req.params.lessonId)
  assertLessonInCourse(lessonIds, lessonId)
  const oid = new Types.ObjectId(lessonId)

  const updated = await Enrollment.findOneAndUpdate(
    { _id: enrollment._id },
    { $addToSet: { completedLessonIds: oid }, $set: { lastLessonId: oid } },
    { new: true },
  )
  if (!updated) throw new ApiError(404, 'Enrollment not found.')

  // Finishing every lesson earns the certificate (and remembers when it happened).
  const { percent } = computeProgress(
    updated.completedLessonIds.map((id) => id.toString()),
    lessonIds,
  )
  if (percent === 100) {
    if (!updated.completedAt) {
      updated.completedAt = new Date()
      await updated.save()
    }
    const course = await Course.findById(updated.courseId)
    if (course) await issueCertificate(currentUser(req), course)
  }

  res.json(respond(updated, lessonIds))
}

export const uncompleteLesson: RequestHandler = async (req, res) => {
  const { enrollment, lessonIds } = await loadOwnEnrollment(req)
  const lessonId = String(req.params.lessonId)
  assertLessonInCourse(lessonIds, lessonId)

  const updated = await Enrollment.findOneAndUpdate(
    { _id: enrollment._id },
    { $pull: { completedLessonIds: new Types.ObjectId(lessonId) } },
    { new: true },
  )
  if (!updated) throw new ApiError(404, 'Enrollment not found.')

  res.json(respond(updated, lessonIds))
}

export const setLastLesson: RequestHandler = async (req, res) => {
  const { lessonId } = lastLessonSchema.parse(req.body)
  const { enrollment, lessonIds } = await loadOwnEnrollment(req)
  assertLessonInCourse(lessonIds, lessonId)

  enrollment.lastLessonId = new Types.ObjectId(lessonId)
  await enrollment.save()

  res.json(respond(enrollment, lessonIds))
}

// ---------- instructor ----------

/** Everyone enrolled in the logged-in instructor's courses, newest first. */
export const listStudentEnrollments: RequestHandler = async (req, res) => {
  const instructorId = await ensureInstructorProfile(currentUser(req))
  const courses = await Course.find({ instructorId }).select('_id')
  const courseIds = courses.map((c) => c._id)

  const enrollments = await Enrollment.find({ courseId: { $in: courseIds } })
    .sort({ createdAt: -1 })
    .limit(MAX_INSTRUCTOR_ROWS)

  const [lessons, users] = await Promise.all([
    loadLessonIds(courseIds),
    User.find({ _id: { $in: enrollments.map((e) => e.userId) } }).select(
      'name avatar email',
    ),
  ])
  const userById = new Map(users.map((u) => [u.id as string, u]))

  res.json({
    success: true,
    data: {
      enrollments: enrollments.map((e) => {
        const student = userById.get(e.userId.toString())
        return {
          ...toPublicEnrollment(e, lessons.get(e.courseId.toString()) ?? []),
          studentName: student?.name ?? 'Former student',
          studentAvatar: student
            ? student.avatar || defaultAvatar(student.email)
            : defaultAvatar(e.userId.toString()),
        }
      }),
    },
  })
}
