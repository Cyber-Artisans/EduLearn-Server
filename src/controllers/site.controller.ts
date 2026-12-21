import type { RequestHandler } from 'express'
import { Category } from '../models/Category'
import { Course } from '../models/Course'
import { Enrollment } from '../models/Enrollment'
import { Instructor } from '../models/Instructor'
import { Module } from '../models/Module'
import { Review } from '../models/Review'
import { SiteContent, type FaqItem, type TeamMemberItem } from '../models/SiteContent'
import { User } from '../models/User'

/** GET /api/stats — public platform totals for the homepage. */
export const getStats: RequestHandler = async (_req, res) => {
  const [students, instructors, courses, categories, enrollments, lessons, lessonsAvailable, reviews] =
    await Promise.all([
      User.countDocuments({ role: 'student' }),
      Instructor.countDocuments(),
      Course.countDocuments({ status: 'published' }),
      Category.countDocuments(),
      Enrollment.countDocuments(),
      Enrollment.aggregate<{ total: number }>([
        {
          $group: {
            _id: null,
            total: { $sum: { $size: { $ifNull: ['$completedLessonIds', []] } } },
          },
        },
      ]),
      // Total lessons across published courses only (derived, not a
      // counter) — draft lessons are not "available" to anyone yet.
      Module.aggregate<{ total: number }>([
        {
          $lookup: {
            from: 'courses',
            localField: 'courseId',
            foreignField: '_id',
            as: 'course',
          },
        },
        { $match: { 'course.status': 'published' } },
        { $group: { _id: null, total: { $sum: { $size: { $ifNull: ['$lessons', []] } } } } },
      ]),
      Review.countDocuments(),
    ])

  res.json({
    success: true,
    data: {
      stats: {
        students,
        instructors,
        courses,
        categories,
        enrollments,
        lessonsCompleted: lessons[0]?.total ?? 0,
        lessonsAvailable: lessonsAvailable[0]?.total ?? 0,
        reviews,
      },
    },
  })
}

/**
 * GET /api/content — public site content (team + FAQs).
 * Returns empty arrays until `npm run seed:content` has populated them.
 */
export const getSiteContent: RequestHandler = async (_req, res) => {
  const docs = await SiteContent.find({ key: { $in: ['team', 'faqs'] } })
  const byKey = new Map(docs.map((d) => [d.key, d.items]))

  const team = ((byKey.get('team') ?? []) as unknown as TeamMemberItem[]).map((m) => ({
    id: m.id,
    name: m.name,
    role: m.role,
    avatar: m.avatar,
    bio: m.bio,
    ...(m.socials?.length ? { socials: m.socials } : {}),
  }))
  const faqs = ((byKey.get('faqs') ?? []) as unknown as FaqItem[]).map((f) => ({
    id: f.id,
    question: f.question,
    answer: f.answer,
  }))

  res.json({ success: true, data: { team, faqs } })
}
