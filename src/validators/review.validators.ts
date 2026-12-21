import { z } from 'zod'

export const createReviewSchema = z.object({
  rating: z
    .number()
    .int('Rating must be a whole number.')
    .min(1, 'Rating must be between 1 and 5.')
    .max(5, 'Rating must be between 1 and 5.'),
  title: z.string().trim().min(1, 'Title is required.').max(120, 'Title is too long.'),
  body: z.string().trim().min(1, 'Review is required.').max(2000, 'Review is too long.'),
})

export const wishlistSyncSchema = z.object({
  courseIds: z.array(z.string()).max(500, 'Too many course ids.'),
})
