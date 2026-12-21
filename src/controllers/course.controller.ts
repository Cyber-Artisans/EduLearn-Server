import type { Request, RequestHandler } from 'express'
import type { FilterQuery } from 'mongoose'
import { currentUser } from '../middleware/auth'
import { Category } from '../models/Category'
import { Enrollment } from '../models/Enrollment'
import {
  Course,
  defaultThumbnail,
  toPublicCourse,
  type CourseDoc,
  type ICourse,
} from '../models/Course'
import { Module, toPublicModule } from '../models/Module'
import { deleteVideoAsset } from '../services/cloudinary'
import { ensureInstructorProfile } from '../services/instructorProfile'
import { deleteQuizzesForModules } from '../services/quiz'
import {
  isCourseOwner,
  makeLessonAccess,
  recalcCourseTotals,
} from '../services/curriculum'
import { ApiError } from '../utils/ApiError'
import { isObjectId } from '../utils/ids'
import { escapeRegex, slugify } from '../utils/slug'
import {
  createCourseSchema,
  listCoursesQuery,
  saveModulesSchema,
  updateCourseSchema,
  type SortOption,
} from '../validators/course.validators'

const SORTS: Record<SortOption, Record<string, 1 | -1>> = {
  popular: { students: -1, _id: 1 },
  rating: { rating: -1, ratingCount: -1, _id: 1 },
  newest: { createdAt: -1, _id: 1 },
  'price-asc': { price: 1, _id: 1 },
  'price-desc': { price: -1, _id: 1 },
}

const PRICE_RULE = 'Price must be greater than 0, or mark the course as free.'

// ---------- helpers ----------

async function findByIdOrSlug(idOrSlug: string): Promise<CourseDoc> {
  const course = isObjectId(idOrSlug)
    ? await Course.findById(idOrSlug)
    : await Course.findOne({ slug: idOrSlug })
  if (!course) throw new ApiError(404, 'Course not found.')
  return course
}

/**
 * Drafts (including unpublished courses) are visible only to the course's
 * owner/admins and to students who enrolled while it was published —
 * unpublishing hides a course from the public but never revokes an existing
 * enrollment. Everyone else gets a 404, so drafts don't leak their existence.
 */
async function assertVisible(req: Request, course: CourseDoc): Promise<void> {
  if (course.status === 'published' || isCourseOwner(req.user, course)) return
  if (req.user) {
    const enrolled = await Enrollment.exists({
      userId: req.user._id,
      courseId: course._id,
    })
    if (enrolled) return
  }
  throw new ApiError(404, 'Course not found.')
}

const PUBLISH_NEEDS_LESSON =
  'Add at least one lesson before publishing this course.'

async function findManageableCourse(req: Request): Promise<CourseDoc> {
  const id = String(req.params.id)
  if (!isObjectId(id)) throw new ApiError(404, 'Course not found.')

  const course = await Course.findById(id)
  if (!course) throw new ApiError(404, 'Course not found.')
  if (!isCourseOwner(currentUser(req), course)) {
    throw new ApiError(403, 'You can only manage your own courses.')
  }
  return course
}

async function uniqueSlug(title: string): Promise<string> {
  const base = slugify(title) || 'course'
  let slug = base
  let n = 2
  while (await Course.exists({ slug })) {
    slug = `${base}-${n}`
    n += 1
  }
  return slug
}

async function findCategory(categoryId: string) {
  const category = await Category.findById(categoryId)
  if (!category) {
    throw new ApiError(400, 'Unknown category.', { categoryId: ['Unknown category.'] })
  }
  return category
}

// ---------- catalog ----------

export const listCourses: RequestHandler = async (req, res) => {
  const q = listCoursesQuery.parse(req.query)

  const filter: FilterQuery<ICourse> = { status: 'published' }
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), 'i')
    filter.$or = [{ title: rx }, { description: rx }, { tags: rx }, { instructorName: rx }]
  }
  if (q.category.length > 0) filter.categoryId = { $in: q.category }
  if (q.level.length > 0) filter.level = { $in: q.level }
  if (q.rating > 0) filter.rating = { $gte: q.rating }
  if (q.price === 'free') filter.isFree = true
  if (q.price === 'paid') filter.isFree = false

  const [total, courses] = await Promise.all([
    Course.countDocuments(filter),
    Course.find(filter)
      .sort(SORTS[q.sort])
      .skip((q.page - 1) * q.limit)
      .limit(q.limit),
  ])

  res.json({
    success: true,
    data: { courses: courses.map(toPublicCourse), total, page: q.page, limit: q.limit },
  })
}

/** The logged-in instructor's own courses, drafts included. */
export const listMyCourses: RequestHandler = async (req, res) => {
  const instructorId = await ensureInstructorProfile(currentUser(req))
  const courses = await Course.find({ instructorId }).sort({ createdAt: -1 })
  res.json({ success: true, data: { courses: courses.map(toPublicCourse) } })
}

export const getCourse: RequestHandler = async (req, res) => {
  const course = await findByIdOrSlug(String(req.params.idOrSlug))
  await assertVisible(req, course)
  res.json({ success: true, data: { course: toPublicCourse(course) } })
}

// ---------- instructor: create / edit / delete ----------

export const createCourse: RequestHandler = async (req, res) => {
  const input = createCourseSchema.parse(req.body)
  const user = currentUser(req)

  const category = await findCategory(input.categoryId)
  const instructorId = await ensureInstructorProfile(user)
  const slug = await uniqueSlug(input.title)

  const course = await Course.create({
    slug,
    title: input.title,
    description: input.description,
    longDescription: input.longDescription || input.description,
    thumbnail: input.thumbnail || defaultThumbnail(slug),
    instructorId,
    instructorName: user.name,
    categoryId: category._id,
    categoryName: category.name,
    level: input.level,
    price: input.isFree ? 0 : input.price,
    isFree: input.isFree,
    tags: input.tags,
    requirements: input.requirements,
    outcomes: input.outcomes,
    // Always a draft: a new course has no lessons yet, so it cannot be
    // published until the instructor adds content and publishes it.
    status: 'draft',
  })

  res.status(201).json({ success: true, data: { course: toPublicCourse(course) } })
}

export const updateCourse: RequestHandler = async (req, res) => {
  const course = await findManageableCourse(req)
  const patch = updateCourseSchema.parse(req.body)

  if (patch.categoryId !== undefined && patch.categoryId !== course.categoryId) {
    const category = await findCategory(patch.categoryId)
    course.categoryId = category._id
    course.categoryName = category.name
  }
  if (patch.title !== undefined) course.title = patch.title
  if (patch.description !== undefined) course.description = patch.description
  if (patch.longDescription !== undefined) course.longDescription = patch.longDescription
  if (patch.thumbnail !== undefined) {
    course.thumbnail = patch.thumbnail || defaultThumbnail(course.slug)
  }
  if (patch.level !== undefined) course.level = patch.level
  if (patch.tags !== undefined) course.tags = patch.tags
  if (patch.requirements !== undefined) course.requirements = patch.requirements
  if (patch.outcomes !== undefined) course.outcomes = patch.outcomes
  if (patch.status !== undefined && patch.status !== course.status) {
    if (patch.status === 'published') {
      // A course needs actual content before it can go public.
      const modules = await Module.find({ courseId: course._id }).select('lessons')
      const lessonCount = modules.reduce((sum, m) => sum + m.lessons.length, 0)
      if (lessonCount === 0) {
        throw new ApiError(400, PUBLISH_NEEDS_LESSON, {
          status: [PUBLISH_NEEDS_LESSON],
        })
      }
    }
    // Unpublishing is always allowed; enrolled students keep their access.
    course.status = patch.status
  }

  if (patch.isFree !== undefined) course.isFree = patch.isFree
  if (patch.price !== undefined) course.price = patch.price
  if (course.isFree) course.price = 0
  if (!course.isFree && course.price <= 0) {
    throw new ApiError(400, PRICE_RULE, { price: [PRICE_RULE] })
  }

  await course.save()
  res.json({ success: true, data: { course: toPublicCourse(course) } })
}

export const deleteCourse: RequestHandler = async (req, res) => {
  const course = await findManageableCourse(req)
  const modules = await Module.find({ courseId: course._id })
  await Promise.all(
    modules.flatMap((m) =>
      m.lessons.flatMap((l) => (l.video ? [deleteVideoAsset(l.video.publicId)] : [])),
    ),
  )
  await deleteQuizzesForModules(modules.map((m) => m._id))
  await Module.deleteMany({ courseId: course._id })
  await Enrollment.deleteMany({ courseId: course._id })
  await course.deleteOne()
  res.json({ success: true, message: 'Course deleted.' })
}

// ---------- curriculum ----------

export const getCourseModules: RequestHandler = async (req, res) => {
  const course = await findByIdOrSlug(String(req.params.idOrSlug))
  await assertVisible(req, course)

  const modules = await Module.find({ courseId: course._id }).sort({ order: 1 })
  const enrolled = req.user
    ? Boolean(await Enrollment.exists({ userId: req.user._id, courseId: course._id }))
    : false
  const canAccess = makeLessonAccess(req.user, course, enrolled)

  res.json({
    success: true,
    data: { modules: modules.map((m) => toPublicModule(m, canAccess)) },
  })
}

/**
 * Saves the whole curriculum. Modules and lessons that arrive with an existing id keep
 * that id (so progress and quizzes stay linked); new ones get fresh ids; anything left
 * out is removed. Uploaded videos are managed separately and survive these edits;
 * pasted video links (lesson.videoUrl) are saved with the curriculum.
 */
export const saveCourseModules: RequestHandler = async (req, res) => {
  const course = await findManageableCourse(req)
  const { modules: incoming } = saveModulesSchema.parse(req.body)

  const existing = await Module.find({ courseId: course._id })
  const existingById = new Map(existing.map((m) => [m.id as string, m]))
  const keptIds = new Set<string>()
  const keptLessonIds = new Set<string>()

  // Remember every uploaded video up front, so removed lessons can be cleaned up afterwards.
  const previousVideos: { lessonId: string; publicId: string }[] = []
  for (const m of existing) {
    for (const l of m.lessons) {
      if (l.video) {
        previousVideos.push({ lessonId: l._id.toString(), publicId: l.video.publicId })
      }
    }
  }

  for (const [index, input] of incoming.entries()) {
    const current = isObjectId(input.id) ? existingById.get(input.id) : undefined
    const currentLessons = new Map(
      (current?.lessons ?? []).map((l) => [l._id.toString(), l]),
    )

    const lessons = input.lessons.map((l) => {
      const previous = isObjectId(l.id) ? currentLessons.get(l.id) : undefined
      if (previous) keptLessonIds.add(previous._id.toString())
      return {
        ...(previous && { _id: previous._id }),
        title: l.title,
        // Keep fractional minutes (seeded placeholder previews are 0.2 min);
        // rounding to whole minutes would silently zero them on save.
        durationMinutes: Math.round(l.durationMinutes * 100) / 100,
        isPreview: l.isPreview,
        description: l.description,
        // Absent videoUrl (older clients) keeps the saved link; '' clears it.
        videoUrl:
          l.videoUrl === undefined ? previous?.videoUrl : l.videoUrl || undefined,
        // Videos are managed by their own endpoints and must survive curriculum edits.
        video: previous?.video,
        resources: l.resources,
      }
    })

    if (current) {
      current.title = input.title
      current.order = index + 1
      current.set('lessons', lessons)
      await current.save()
      keptIds.add(current.id as string)
    } else {
      const created = await Module.create({
        courseId: course._id,
        title: input.title,
        order: index + 1,
        lessons,
      })
      keptIds.add(created.id as string)
    }
  }

  const removed = existing.filter((m) => !keptIds.has(m.id as string)).map((m) => m._id)
  if (removed.length > 0) {
    await deleteQuizzesForModules(removed)
    await Module.deleteMany({ _id: { $in: removed } })
  }

  // Videos of lessons that are no longer in the curriculum stop using storage.
  await Promise.all(
    previousVideos
      .filter((v) => !keptLessonIds.has(v.lessonId))
      .map((v) => deleteVideoAsset(v.publicId)),
  )

  await recalcCourseTotals(course._id)

  // A published course with no lessons left goes back to draft rather than
  // staying public as an empty shell.
  const remainingLessons = incoming.reduce((sum, m) => sum + m.lessons.length, 0)
  if (course.status === 'published' && remainingLessons === 0) {
    await Course.updateOne({ _id: course._id }, { status: 'draft' })
  }

  const [fresh, saved] = await Promise.all([
    Course.findById(course._id),
    Module.find({ courseId: course._id }).sort({ order: 1 }),
  ])
  const canAccess = makeLessonAccess(req.user, course, false)

  res.json({
    success: true,
    data: {
      course: fresh ? toPublicCourse(fresh) : toPublicCourse(course),
      modules: saved.map((m) => toPublicModule(m, canAccess)),
    },
  })
}
