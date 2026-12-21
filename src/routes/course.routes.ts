import { Router } from 'express'
import {
  createCourse,
  deleteCourse,
  getCourse,
  getCourseModules,
  listCourses,
  listMyCourses,
  saveCourseModules,
  updateCourse,
} from '../controllers/course.controller'
import {
  confirmUpload,
  createUploadSignature,
  removeVideo,
} from '../controllers/lessonVideo.controller'
import {
  deleteQuiz,
  getQuizForEditing,
  saveQuiz,
} from '../controllers/quizAuthoring.controller'
import { listCourseReviews, upsertCourseReview } from '../controllers/review.controller'
import { authenticate, optionalAuthenticate, requireRole } from '../middleware/auth'

export const courseRouter = Router()

// Public catalog
courseRouter.get('/', listCourses)

// Must come before '/:idOrSlug' so "mine" is not treated as a course slug.
courseRouter.get('/mine', authenticate, requireRole('instructor'), listMyCourses)

courseRouter.get('/:idOrSlug', optionalAuthenticate, getCourse)
courseRouter.get('/:idOrSlug/modules', optionalAuthenticate, getCourseModules)
courseRouter.get('/:idOrSlug/reviews', optionalAuthenticate, listCourseReviews)
courseRouter.post('/:idOrSlug/reviews', authenticate, upsertCourseReview)

// Instructor tools
courseRouter.post('/', authenticate, requireRole('instructor'), createCourse)
courseRouter.patch('/:id', authenticate, requireRole('instructor', 'admin'), updateCourse)
courseRouter.delete('/:id', authenticate, requireRole('instructor', 'admin'), deleteCourse)
// Lesson videos (instructor): sign an upload -> browser uploads to Cloudinary -> confirm
const manage = [authenticate, requireRole('instructor', 'admin')]
courseRouter.post(
  '/:courseId/lessons/:lessonId/video/upload-signature',
  ...manage,
  createUploadSignature,
)
courseRouter.post('/:courseId/lessons/:lessonId/video/confirm', ...manage, confirmUpload)
courseRouter.delete('/:courseId/lessons/:lessonId/video', ...manage, removeVideo)

// Module quizzes (instructor)
courseRouter.get('/:courseId/modules/:moduleId/quiz', ...manage, getQuizForEditing)
courseRouter.put('/:courseId/modules/:moduleId/quiz', ...manage, saveQuiz)
courseRouter.delete('/:courseId/modules/:moduleId/quiz', ...manage, deleteQuiz)

courseRouter.put(
  '/:id/modules',
  authenticate,
  requireRole('instructor', 'admin'),
  saveCourseModules,
)
