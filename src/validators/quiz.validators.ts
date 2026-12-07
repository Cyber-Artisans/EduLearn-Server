import { z } from 'zod'

const question = z
  .object({
    id: z.string().optional(),
    question: z.string().trim().min(3, 'Write the question.').max(300, 'A question can be up to 300 characters.'),
    options: z
      .array(z.string().trim().min(1, 'Options cannot be empty.').max(200, 'An option can be up to 200 characters.'))
      .min(2, 'Add at least two options.')
      .max(6, 'A question can have up to 6 options.'),
    correctIndex: z.number().int().min(0),
    explanation: z.string().trim().max(500, 'An explanation can be up to 500 characters.').default(''),
  })
  .refine((q) => q.correctIndex < q.options.length, {
    path: ['correctIndex'],
    message: 'Mark which option is correct.',
  })

export const saveQuizSchema = z.object({
  title: z.string().trim().min(1, 'Give the quiz a title.').max(100).default('Module quiz'),
  passingScore: z
    .number()
    .int()
    .min(1, 'The pass mark must be between 1 and 100.')
    .max(100, 'The pass mark must be between 1 and 100.')
    .default(70),
  questions: z
    .array(question)
    .min(1, 'Add at least one question.')
    .max(50, 'A quiz can have up to 50 questions.'),
})

export const submitAttemptSchema = z.object({
  answers: z.array(z.number().int()).min(1).max(50),
})
