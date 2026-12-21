import { z } from 'zod'
import { LEVELS, type Level } from '../models/Course'
import {
  isValidLessonVideoUrl,
  LESSON_VIDEO_URL_MESSAGE,
} from '../utils/videoUrl'

// --- Course fields (same rules as the frontend course form) ---
const title = z
  .string()
  .trim()
  .min(8, 'Title must be at least 8 characters.')
  .max(120, 'Title must be at most 120 characters.')
const description = z
  .string()
  .trim()
  .min(30, 'Description must be at least 30 characters.')
  .max(300, 'Description must be at most 300 characters.')
const longDescription = z.string().trim().max(5000, 'Details are too long.')
const thumbnail = z.union([
  z.literal(''),
  z.string().trim().regex(/^https?:\/\/.+/i, 'Thumbnail must be a valid http(s) URL.'),
])
const categoryId = z.string().trim().min(1, 'Choose a category.')
const level = z.enum(LEVELS)
const price = z.number().min(0).max(10000)
const isFree = z.boolean()
const tags = z.array(z.string().trim().min(1).max(30)).max(10)
const bulletList = z.array(z.string().trim().min(1).max(200)).max(20)
const status = z.enum(['draft', 'published'])

export const createCourseSchema = z
  .object({
    title,
    description,
    longDescription: longDescription.optional(),
    thumbnail: thumbnail.default(''),
    categoryId,
    level,
    price: price.default(0),
    isFree: isFree.default(false),
    tags: tags.default([]),
    requirements: bulletList.default([]),
    outcomes: bulletList.default([]),
    // New courses always start as drafts (enforced in the controller too);
    // publishing is a separate, validated step once lessons exist.
    status: status.default('draft'),
  })
  .refine((d) => d.isFree || d.price > 0, {
    path: ['price'],
    message: 'Price must be greater than 0, or mark the course as free.',
  })

export const updateCourseSchema = z
  .object({
    title,
    description,
    longDescription,
    thumbnail,
    categoryId,
    level,
    price,
    isFree,
    tags,
    requirements: bulletList,
    outcomes: bulletList,
    status,
  })
  .partial()

// --- Catalog query (?search=&category=&level=&rating=&price=&sort=&page=&limit=) ---
const toArray = (value: string | string[] | undefined): string[] =>
  value === undefined ? [] : Array.isArray(value) ? value : [value]

export const SORT_OPTIONS = ['popular', 'rating', 'newest', 'price-asc', 'price-desc'] as const
export type SortOption = (typeof SORT_OPTIONS)[number]

export const listCoursesQuery = z.object({
  search: z.string().trim().max(100).optional(),
  category: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform(toArray),
  level: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) =>
      toArray(v).filter((l): l is Level => (LEVELS as readonly string[]).includes(l)),
    ),
  rating: z.coerce.number().min(0).max(5).default(0),
  price: z.enum(['all', 'free', 'paid']).default('all'),
  sort: z.enum(SORT_OPTIONS).default('popular'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

// --- Curriculum (the whole module list is saved in one go) ---
const resource = z.object({
  label: z.string().trim().min(1).max(80),
  // http(s) links only (or "#"), so a saved link can never be a javascript: URL.
  url: z
    .string()
    .trim()
    .regex(/^(https?:\/\/|#)/i, 'Resource links must start with http:// or https://'),
})

const lessonInput = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1, 'Lesson title is required.').max(150),
  durationMinutes: z.number().min(0).max(600).default(0),
  isPreview: z.boolean().default(false),
  description: z.string().trim().max(2000).default(''),
  // Optional pasted video link (YouTube/Vimeo/direct MP4/WebM). Absent means
  // "leave the saved link alone" (older clients); '' clears it.
  videoUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => v === '' || isValidLessonVideoUrl(v), {
      message: LESSON_VIDEO_URL_MESSAGE,
    })
    .optional(),
  resources: z.array(resource).max(10).default([]),
})

const moduleInput = z.object({
  id: z.string().optional(),
  title: z.string().trim().min(1, 'Module title is required.').max(120),
  lessons: z.array(lessonInput).max(100).default([]),
})

export const saveModulesSchema = z.object({
  modules: z.array(moduleInput).max(50),
})
