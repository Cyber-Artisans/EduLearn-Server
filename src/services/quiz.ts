import type { Types } from 'mongoose'
import { Quiz } from '../models/Quiz'
import { QuizAttempt } from '../models/QuizAttempt'

/** Deletes the quizzes of these modules, together with everyone's attempts at them. */
export async function deleteQuizzesForModules(moduleIds: Types.ObjectId[]): Promise<void> {
  if (moduleIds.length === 0) return
  const quizzes = await Quiz.find({ moduleId: { $in: moduleIds } }).select('_id')
  if (quizzes.length === 0) return

  const quizIds = quizzes.map((q) => q._id)
  await Promise.all([
    QuizAttempt.deleteMany({ quizId: { $in: quizIds } }),
    Quiz.deleteMany({ _id: { $in: quizIds } }),
  ])
}
