import { z } from 'zod'

export const assistantChatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'A message is required.')
    .max(1000, 'Message is too long (1000 characters max).'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(2000),
      }),
    )
    .max(20, 'Too much history.')
    .optional(),
})
