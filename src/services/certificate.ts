import type { Types } from 'mongoose'
import { Certificate, type CertificateDoc } from '../models/Certificate'
import { Course } from '../models/Course'
import { Enrollment } from '../models/Enrollment'
import { generateCertificateCode } from './certificateCode'

const MAX_CODE_ATTEMPTS = 5

/**
 * Gives a student their certificate for a course. Safe to call many times: the same
 * student and course always return the same certificate.
 */
export async function issueCertificate(
  student: { _id: Types.ObjectId; name: string },
  course: { _id: Types.ObjectId; title: string; instructorName: string },
): Promise<CertificateDoc> {
  const find = () => Certificate.findOne({ userId: student._id, courseId: course._id })

  const existing = await find()
  if (existing) return existing

  for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt++) {
    try {
      return await Certificate.create({
        userId: student._id,
        courseId: course._id,
        studentName: student.name,
        courseName: course.title,
        instructorName: course.instructorName,
        certificateCode: generateCertificateCode(),
      })
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err
      // Either a parallel request just issued this certificate, or the random code
      // happened to collide. Return the first case; retry with a new code for the second.
      const raced = await find()
      if (raced) return raced
    }
  }
  throw new Error('Could not generate a unique certificate code.')
}

/**
 * Issues certificates for courses the student finished before certificates were stored
 * on the server, so nobody loses one they already earned.
 */
export async function backfillCertificates(
  student: { _id: Types.ObjectId; name: string },
): Promise<void> {
  const completed = await Enrollment.find({
    userId: student._id,
    completedAt: { $exists: true },
  }).select('courseId')
  if (completed.length === 0) return

  const have = await Certificate.find({ userId: student._id }).select('courseId')
  const haveIds = new Set(have.map((c) => c.courseId.toString()))
  const missing = completed.filter((e) => !haveIds.has(e.courseId.toString()))
  if (missing.length === 0) return

  const courses = await Course.find({ _id: { $in: missing.map((e) => e.courseId) } })
  for (const course of courses) await issueCertificate(student, course)
}
