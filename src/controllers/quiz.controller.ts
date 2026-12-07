import type { Request, RequestHandler } from 'express'
import { currentUser } from '../middleware/auth'
import { Course, type CourseDoc } from '../models/Course'
import { Enrollment } from '../models/Enrollment'
import { Module, type ModuleDoc } from '../models/Module'
import { Quiz, toPublicQuiz, type QuizDoc } from '../models/Quiz'
import { QuizAttempt, toPublicAttempt } from '../models/QuizAttempt'
import { isCourseOwner } from '../services/curriculum'
import { checkAnswers, gradeQuiz } from '../services/quizGrading'
import { ApiError } from '../utils/ApiError'
import { isObjectId } from '../utils/ids'
import { submitAttemptSchema } from '../validators/quiz.validators'

interface QuizContext {
  quiz: QuizDoc
  mod: ModuleDoc
  course: CourseDoc
}

/** The quiz in the URL, if the logged-in user may take it (enrolled, or the course's instructor). */
async function loadQuizForUser(req: Request): Promise<QuizContext> {
  const quizId = String(req.params.quizId)
  if (!isObjectId(quizId)) throw new ApiError(404, 'Quiz not found.')

  const quiz = await Quiz.findById(quizId)
  if (!quiz) throw new ApiError(404, 'Quiz not found.')

  const [mod, course] = await Promise.all([
    Module.findById(quiz.moduleId),
    Course.findById(quiz.courseId),
  ])
  if (!mod || !course) throw new ApiError(404, 'Quiz not found.')

  const user = currentUser(req)
  if (!isCourseOwner(user, course)) {
    const enrolled = await Enrollment.exists({ userId: user._id, courseId: course._id })
    if (!enrolled) throw new ApiError(403, 'Enroll in this course to take its quizzes.')
  }
  return { quiz, mod, course }
}

/** The questions only - no correct answers and no explanations. */
export const getQuizForTaking: RequestHandler = async (req, res) => {
  const { quiz, mod } = await loadQuizForUser(req)
  res.json({ success: true, data: { quiz: toPublicQuiz(quiz, mod.order, false) } })
}

/** Grades the answers on the server, saves the attempt, then reveals the answers for review. */
export const submitAttempt: RequestHandler = async (req, res) => {
  const { answers } = submitAttemptSchema.parse(req.body)
  const { quiz, mod } = await loadQuizForUser(req)

  const problem = checkAnswers(answers, quiz.questions)
  if (problem) throw new ApiError(400, problem)

  const { score, passed } = gradeQuiz(answers, quiz.questions, quiz.passingScore)
  const attempt = await QuizAttempt.create({
    userId: currentUser(req)._id,
    quizId: quiz._id,
    courseId: quiz.courseId,
    answers,
    score,
    passed,
  })

  res.status(201).json({
    success: true,
    data: {
      attempt: toPublicAttempt(attempt),
      quiz: toPublicQuiz(quiz, mod.order, true),
    },
  })
}

/** All of the logged-in user's attempts, newest first. */
export const listMyAttempts: RequestHandler = async (req, res) => {
  const attempts = await QuizAttempt.find({ userId: currentUser(req)._id })
    .sort({ createdAt: -1 })
    .limit(500)
  res.json({ success: true, data: { attempts: attempts.map(toPublicAttempt) } })
}
