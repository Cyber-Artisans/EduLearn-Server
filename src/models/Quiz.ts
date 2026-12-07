import { Schema, model, type HydratedDocument, type Types } from 'mongoose'

export interface IQuizQuestion {
  _id: Types.ObjectId
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

export interface IQuiz {
  courseId: Types.ObjectId
  /** One quiz per module. */
  moduleId: Types.ObjectId
  title: string
  /** Percent (1-100) needed to pass. */
  passingScore: number
  questions: IQuizQuestion[]
  createdAt: Date
  updatedAt: Date
}

const questionSchema = new Schema<IQuizQuestion>({
  question: { type: String, required: true, trim: true, maxlength: 300 },
  options: {
    type: [String],
    validate: {
      validator: (v: string[]) => v.length >= 2 && v.length <= 6,
      message: 'A question needs between 2 and 6 options.',
    },
  },
  correctIndex: { type: Number, required: true, min: 0 },
  explanation: { type: String, default: '', maxlength: 500 },
})

const quizSchema = new Schema<IQuiz>(
  {
    courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    moduleId: { type: Schema.Types.ObjectId, ref: 'Module', required: true, unique: true },
    title: { type: String, default: 'Module quiz', trim: true, maxlength: 100 },
    passingScore: { type: Number, default: 70, min: 1, max: 100 },
    questions: { type: [questionSchema], default: [] },
  },
  { timestamps: true },
)

export const Quiz = model<IQuiz>('Quiz', quizSchema)
export type QuizDoc = HydratedDocument<IQuiz>

/**
 * The quiz shape the frontend expects (matches src/types/quiz.ts).
 * `withAnswers: false` is what students get before submitting: no correct answers
 * and no explanations ever leave the server until they have answered.
 */
export function toPublicQuiz(quiz: QuizDoc, moduleOrder: number, withAnswers: boolean) {
  return {
    id: quiz.id as string,
    courseId: quiz.courseId.toString(),
    moduleId: quiz.moduleId.toString(),
    moduleOrder,
    title: quiz.title,
    passingScore: quiz.passingScore,
    questions: quiz.questions.map((q) => ({
      id: q._id.toString(),
      question: q.question,
      options: [...q.options],
      ...(withAnswers
        ? { correctIndex: q.correctIndex, explanation: q.explanation }
        : {}),
    })),
  }
}
