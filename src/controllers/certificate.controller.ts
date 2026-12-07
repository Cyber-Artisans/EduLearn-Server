import type { RequestHandler } from 'express'
import { currentUser } from '../middleware/auth'
import { Certificate, toPublicCertificate } from '../models/Certificate'
import { backfillCertificates } from '../services/certificate'
import { CERTIFICATE_CODE_PATTERN } from '../services/certificateCode'
import { ApiError } from '../utils/ApiError'

/** The logged-in student's certificates, newest first. */
export const listMyCertificates: RequestHandler = async (req, res) => {
  const user = currentUser(req)

  // Courses finished before certificates were stored on the server get theirs now.
  await backfillCertificates(user)

  const certificates = await Certificate.find({ userId: user._id }).sort({ createdAt: -1 })
  res.json({
    success: true,
    data: { certificates: certificates.map(toPublicCertificate) },
  })
}

/** Public: lets anyone check that a certificate code is real. Shows no account details. */
export const verifyCertificate: RequestHandler = async (req, res) => {
  const code = String(req.params.code).trim().toUpperCase()
  const notFound = new ApiError(404, 'No certificate was found with that code.')

  if (!CERTIFICATE_CODE_PATTERN.test(code)) throw notFound
  const certificate = await Certificate.findOne({ certificateCode: code })
  if (!certificate) throw notFound

  res.json({
    success: true,
    data: {
      certificate: {
        certificateCode: certificate.certificateCode,
        studentName: certificate.studentName,
        courseName: certificate.courseName,
        instructorName: certificate.instructorName,
        issuedAt: certificate.createdAt.toISOString(),
      },
    },
  })
}
