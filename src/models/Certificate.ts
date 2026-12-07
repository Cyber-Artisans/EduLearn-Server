import { Schema, model, type HydratedDocument, type Types } from 'mongoose'

export interface ICertificate {
  userId: Types.ObjectId
  /** Kept even if the course is deleted later: a certificate is a permanent record. */
  courseId: Types.ObjectId
  // Names are copied at issue time so the certificate never changes afterwards.
  studentName: string
  courseName: string
  instructorName: string
  /** Random, unguessable public code, e.g. EDL-A7F2-9C1B. */
  certificateCode: string
  createdAt: Date
}

const certificateSchema = new Schema<ICertificate>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true },
    studentName: { type: String, required: true },
    courseName: { type: String, required: true },
    instructorName: { type: String, required: true },
    certificateCode: { type: String, required: true, unique: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
)

// One certificate per student per course.
certificateSchema.index({ userId: 1, courseId: 1 }, { unique: true })

export const Certificate = model<ICertificate>('Certificate', certificateSchema)
export type CertificateDoc = HydratedDocument<ICertificate>

/** The certificate shape the frontend expects (matches src/types/certificate.ts). */
export function toPublicCertificate(cert: CertificateDoc) {
  return {
    id: cert.id as string,
    userId: cert.userId.toString(),
    courseId: cert.courseId.toString(),
    studentName: cert.studentName,
    courseName: cert.courseName,
    instructorName: cert.instructorName,
    issuedAt: cert.createdAt.toISOString(),
    certificateCode: cert.certificateCode,
  }
}
