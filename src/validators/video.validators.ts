import { z } from 'zod'

export const confirmVideoSchema = z.object({
  // Only used if Cloudinary does not report the length itself.
  durationSeconds: z.number().positive().max(60 * 60 * 24).optional(),
})
