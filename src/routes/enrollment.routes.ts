import { Router } from 'express'
import {
  completeLesson,
  enroll,
  listMyEnrollments,
  listStudentEnrollments,
  setLastLesson,
  uncompleteLesson,
  unenroll,
} from '../controllers/enrollment.controller'
import { authenticate, requireRole } from '../middleware/auth'

export const enrollmentRouter = Router()

enrollmentRouter.use(authenticate)

// Student
enrollmentRouter.get('/me', listMyEnrollments)
enrollmentRouter.post('/', enroll)
enrollmentRouter.delete('/:courseId', unenroll)
enrollmentRouter.post('/:courseId/lessons/:lessonId/complete', completeLesson)
enrollmentRouter.delete('/:courseId/lessons/:lessonId/complete', uncompleteLesson)
enrollmentRouter.put('/:courseId/last-lesson', setLastLesson)

// Instructor: who is enrolled in my courses
enrollmentRouter.get('/instructor', requireRole('instructor'), listStudentEnrollments)
