import type { RequestHandler } from 'express'
import { env } from '../config/env'
import { Category } from '../models/Category'
import { Course } from '../models/Course'
import { chatWithAssistant } from '../services/assistant'
import { ApiError } from '../utils/ApiError'
import { assistantChatSchema } from '../validators/assistant.validators'

/**
 * POST /api/assistant/chat — public EduLearn Assistant.
 * Grounded in the real published catalog; Gemini when configured, honest
 * catalog fallback otherwise. Never 500s because of the AI provider.
 */
export const assistantChat: RequestHandler = async (req, res) => {
  const parsed = assistantChatSchema.safeParse(req.body)
  if (!parsed.success) {
    throw new ApiError(400, 'Please check your message.', parsed.error.flatten().fieldErrors)
  }
  const { message, history = [] } = parsed.data

  try {
    const [courses, categories] = await Promise.all([
      Course.find({ status: 'published' })
        .sort({ rating: -1, students: -1 })
        .limit(60)
        .lean(),
      Category.find().sort({ order: 1, name: 1 }).lean(),
    ])

    const result = await chatWithAssistant(
      message,
      history,
      courses.map((course) => ({
        slug: course.slug,
        title: course.title,
        description: course.description,
        instructorName: course.instructorName,
        categoryName: course.categoryName,
        level: course.level,
        rating: course.rating,
        ratingCount: course.ratingCount,
        students: course.students,
        lessonCount: course.lessonCount,
        durationHours: course.durationHours,
        price: course.price,
        isFree: course.isFree,
        tags: course.tags ?? [],
      })),
      categories.map((category) => ({ name: category.name })),
      { apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL },
    )

    res.json({ success: true, data: result })
  } catch (error) {
    console.error('EduLearn Assistant failed:', error)
    res.json({
      success: true,
      data: {
        reply:
          'Sorry, I could not check our courses just now. Please browse the catalog at /courses, or ask me again in a moment with a topic, your level, or a budget.',
        source: 'fallback',
        courses: [],
      },
    })
  }
}
