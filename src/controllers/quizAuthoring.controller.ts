import type { Request, RequestHandler } from 'express'
import { Types } from 'mongoose'
import { currentUser } from '../middleware/auth'
import { Course } from '../models/Course'
import { Module, type ModuleDoc } from '../models/Module'
import { Quiz, toPublicQuiz } from '../models/Quiz'
import { QuizAttempt } from '../models/QuizAttempt'
import { isCourseOwner } from '../services/curriculum'
import { ApiError } from '../utils/ApiError'
import { isObjectId } from '../utils/ids'
import { saveQuizSchema } from '../validators/quiz.validators'

/** The module in the URL, if it belongs to a course the user manages. */
async function loadManageableModule(req: Request): Promise<ModuleDoc> {
  const courseId = String(req.params.courseId)
  const moduleId = String(req.params.moduleId)
  if (!isObjectId(courseId) || !isObjectId(moduleId)) {
    throw new ApiError(404, 'Module not found.')
  }

  const course = await Course.findById(courseId)
  if (!course) throw new ApiError(404, 'Course not found.')
  if (!isCourseOwner(currentUser(req), course)) {
    throw new ApiError(403, 'You can only manage your own courses.')
  }

  const mod = await Module.findOne({ _id: moduleId, courseId: course._id })
  if (!mod) {
    throw new ApiError(404, 'Module not found. Wait for the curriculum to save, then try again.')
  }
  return mod
}

/** The quiz with its correct answers, for the instructor's editor. */
export const getQuizForEditing: RequestHandler = async (req, res) => {
  const mod = await loadManageableModule(req)
  const quiz = await Quiz.findOne({ moduleId: mod._id })
  if (!quiz) throw new ApiError(404, 'This module has no quiz yet.')
  res.json({ success: true, data: { quiz: toPublicQuiz(quiz, mod.order, true) } })
}

/** Creates the module's quiz, or replaces its questions. */
export const saveQuiz: RequestHandler = async (req, res) => {
  const input = saveQuizSchema.parse(req.body)
  const mod = await loadManageableModule(req)
  const existing = await Quiz.findOne({ moduleId: mod._id })

  const knownIds = new Set((existing?.questions ?? []).map((q) => q._id.toString()))
  const questions = input.questions.map((q) => ({
    // Keep a question's id when it is an existing question of this quiz.
    _id: q.id !== undefined && knownIds.has(q.id) ? new Types.ObjectId(q.id) : new Types.ObjectId(),
    question: q.question,
    options: q.options,
    correctIndex: q.correctIndex,
    explanation: q.explanation,
  }))

  const quiz =
    existing ??
    new Quiz({
      courseId: mod.courseId,
      moduleId: mod._id,
      title: input.title,
      passingScore: input.passingScore,
      questions,
    })

  if (existing) {
    existing.title = input.title
    existing.passingScore = input.passingScore
    existing.set('questions', questions)
  }
  await quiz.save()

  if (!existing) await Module.updateOne({ _id: mod._id }, { quizId: quiz._id })

  res
    .status(existing ? 200 : 201)
    .json({ success: true, data: { quiz: toPublicQuiz(quiz, mod.order, true) } })
}

export const deleteQuiz: RequestHandler = async (req, res) => {
  const mod = await loadManageableModule(req)
  const quiz = await Quiz.findOne({ moduleId: mod._id })

  if (quiz) {
    await QuizAttempt.deleteMany({ quizId: quiz._id })
    await quiz.deleteOne()
  }
  await Module.updateOne({ _id: mod._id }, { $unset: { quizId: '' } })

  res.json({ success: true, message: 'Quiz deleted.' })
}
