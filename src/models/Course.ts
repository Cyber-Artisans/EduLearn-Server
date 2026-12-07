import { Schema, model, type HydratedDocument, type Types } from 'mongoose'

export const LEVELS = ['Beginner', 'Intermediate', 'Advanced'] as const
export type Level = (typeof LEVELS)[number]

export const COURSE_STATUSES = ['draft', 'published'] as const
export type CourseStatus = (typeof COURSE_STATUSES)[number]

export interface ICourse {
  slug: string
  title: string
  description: string
  longDescription: string
  thumbnail: string
  instructorId: Types.ObjectId
  instructorName: string
  categoryId: string
  categoryName: string
  level: Level
  /** Average rating and count - kept up to date by the reviews feature. */
  rating: number
  ratingCount: number
  /** Enrolled students - kept up to date by the enrollments feature. */
  students: number
  /** Derived from the curriculum whenever it is saved. */
  lessonCount: number
  durationHours: number
  price: number
  isFree: boolean
  tags: string[]
  outcomes: string[]
  requirements: string[]
  status: CourseStatus
  createdAt: Date
  updatedAt: Date
}

const courseSchema = new Schema<ICourse>(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 300 },
    longDescription: { type: String, default: '', maxlength: 5000 },
    thumbnail: { type: String, default: '' },
    instructorId: {
      type: Schema.Types.ObjectId,
      ref: 'Instructor',
      required: true,
      index: true,
    },
    instructorName: { type: String, required: true },
    categoryId: { type: String, ref: 'Category', required: true },
    categoryName: { type: String, required: true },
    level: { type: String, enum: LEVELS, required: true },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    students: { type: Number, default: 0, min: 0 },
    lessonCount: { type: Number, default: 0, min: 0 },
    durationHours: { type: Number, default: 0, min: 0 },
    price: { type: Number, default: 0, min: 0 },
    isFree: { type: Boolean, default: false },
    tags: { type: [String], default: [] },
    outcomes: { type: [String], default: [] },
    requirements: { type: [String], default: [] },
    status: { type: String, enum: COURSE_STATUSES, default: 'published' },
  },
  { timestamps: true },
)

courseSchema.index({ status: 1, categoryId: 1 })

export const Course = model<ICourse>('Course', courseSchema)
export type CourseDoc = HydratedDocument<ICourse>

export function defaultThumbnail(seed: string): string {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/600/400`
}

/** The course shape the frontend expects (matches src/types/course.ts). */
export function toPublicCourse(course: CourseDoc) {
  return {
    id: course.id as string,
    slug: course.slug,
    title: course.title,
    description: course.description,
    ...(course.longDescription && { longDescription: course.longDescription }),
    thumbnail: course.thumbnail || defaultThumbnail(course.slug),
    instructorId: course.instructorId.toString(),
    instructorName: course.instructorName,
    categoryId: course.categoryId,
    categoryName: course.categoryName,
    level: course.level,
    rating: course.rating,
    ratingCount: course.ratingCount,
    students: course.students,
    lessonCount: course.lessonCount,
    durationHours: course.durationHours,
    price: course.price,
    isFree: course.isFree,
    tags: course.tags,
    outcomes: course.outcomes,
    requirements: course.requirements,
    status: course.status,
    createdAt: course.createdAt.toISOString().slice(0, 10),
  }
}
