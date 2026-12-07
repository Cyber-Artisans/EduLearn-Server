import { z } from 'zod'
import { isObjectId } from '../utils/ids'

export const enrollSchema = z.object({
  courseId: z.string().refine(isObjectId, 'Invalid course id.'),
})

export const lastLessonSchema = z.object({
  lessonId: z.string().refine(isObjectId, 'Invalid lesson id.'),
})
