import { randomBytes } from 'node:crypto'
import bcrypt from 'bcryptjs'
import type { Types } from 'mongoose'
import { connectDB, disconnectDB } from '../config/db'
import { Category } from '../models/Category'
import { Course } from '../models/Course'
import { Enrollment } from '../models/Enrollment'
import { Instructor } from '../models/Instructor'
import { Module } from '../models/Module'
import { Quiz } from '../models/Quiz'
import { Review } from '../models/Review'
import { SiteContent } from '../models/SiteContent'
import { User } from '../models/User'
import { recomputeAllCourseFigures } from '../services/courseFigures'
import { recalcCourseTotals } from '../services/curriculum'
import { recomputeCourseRating } from '../services/reviews'
import {
  SEEDED_PLACEHOLDER_DURATION_MINUTES,
  SEEDED_PLACEHOLDER_VIDEO_URL,
  repairSeededContent,
} from '../services/seedRepair'
import { seedLessonVideos, seedVideoUrl } from './lessonVideos'
import categoriesJson from './data/categories.json'
import coursesJson from './data/courses.json'
import faqsJson from './data/faqs.json'
import instructorsJson from './data/instructors.json'
import quizzesJson from './data/quizzes.json'
import reviewsJson from './data/reviews.json'
import teamJson from './data/team.json'

// Seed data copied from the frontend's mock files (src/data/*).
interface SeedCategory {
  id: string
  name: string
  icon: string
  color: 'primary' | 'secondary' | 'accent' | 'info' | 'success' | 'warning' | 'error' | 'neutral'
}
interface SeedInstructor {
  id: string
  name: string
  avatar: string
  headline: string
  bio: string
  socials?: { label: string; url: string }[]
}
interface SeedQuiz {
  title: string
  passingScore: number
  questions: {
    question: string
    options: string[]
    correctIndex: number
    explanation: string
  }[]
}
interface SeedCourse {
  id: string
  slug: string
  title: string
  description: string
  longDescription?: string
  thumbnail: string
  instructorId: string
  instructorName: string
  categoryId: string
  categoryName: string
  level: 'Beginner' | 'Intermediate' | 'Advanced'
  rating: number
  ratingCount: number
  students: number
  price: number
  isFree: boolean
  tags: string[]
  outcomes?: string[]
  requirements?: string[]
  createdAt: string
}

interface SeedReviewer {
  name: string
  avatar: string
}
interface SeedReviewTemplate {
  rating: number
  title: string
  body: string
  createdAt: string
  helpfulCount: number
}

const categories = categoriesJson as unknown as SeedCategory[]
const instructors = instructorsJson as unknown as SeedInstructor[]
const courses = coursesJson as unknown as SeedCourse[]
// course seed id -> module order -> quiz
const quizzes = quizzesJson as unknown as Record<string, Record<string, SeedQuiz>>
const team = teamJson as unknown as Record<string, unknown>[]
const faqs = faqsJson as unknown as Record<string, unknown>[]
const seedReviewers = (reviewsJson as unknown as { reviewers: SeedReviewer[] }).reviewers
const seedReviewTemplates = (reviewsJson as unknown as { templates: SeedReviewTemplate[] })
  .templates

// The demo instructor account becomes Sarah Chen, so logging in shows her courses.
const USER_EMAIL_BY_SEED_INSTRUCTOR: Record<string, string> = {
  'i-001': 'instructor@edulearn.dev',
}

function lesson(title: string, isPreview = false) {
  return {
    title,
    durationMinutes: SEEDED_PLACEHOLDER_DURATION_MINUTES,
    isPreview,
    description: `In this lesson we cover ${title.toLowerCase()}. By the end you'll have a working example you can build on.`,
    videoUrl: SEEDED_PLACEHOLDER_VIDEO_URL,
    resources: [],
  }
}

/**
 * Subject-specific curriculum with real third-party lesson videos (see
 * seed/lessonVideos.ts). Courses without curated videos fall back to the
 * old generic outline with the placeholder clip.
 */
function curriculumFor(courseId: Types.ObjectId, slug: string) {
  const curated = seedLessonVideos[slug]
  if (curated) {
    return curated.map((mod, i) => ({
      courseId,
      order: i + 1,
      title: mod.title,
      lessons: mod.lessons.map((l) => ({
        title: l.title,
        durationMinutes: l.durationMinutes,
        isPreview: l.isPreview,
        description: l.description,
        videoUrl: seedVideoUrl(l),
        resources: [],
      })),
    }))
  }
  const outline = [
    {
      title: 'Introduction & Setup',
      lessons: [
        lesson('Welcome and course overview', true),
        lesson('Installing the tools', true),
        lesson('Your first project'),
      ],
    },
    {
      title: 'Core Fundamentals',
      lessons: [
        lesson('Core concepts explained'),
        lesson('Hands-on practice'),
        lesson('Common pitfalls'),
        lesson('Mini project'),
      ],
    },
    {
      title: 'Advanced Patterns',
      lessons: [
        lesson('Advanced techniques'),
        lesson('Performance and scaling'),
        lesson('Real-world case study'),
      ],
    },
    {
      title: 'Wrap-up & Next Steps',
      lessons: [lesson('Putting it all together'), lesson('Where to go from here')],
    },
  ]
  return outline.map((m, i) => ({ courseId, order: i + 1, ...m }))
}

async function seedCategories() {
  for (const [index, c] of categories.entries()) {
    await Category.updateOne(
      { _id: c.id },
      { $setOnInsert: { name: c.name, icon: c.icon, color: c.color, order: index } },
      { upsert: true },
    )
  }
  console.log(`Categories ready: ${categories.length}`)
}

async function seedInstructors(): Promise<Map<string, Types.ObjectId>> {
  const idBySeedId = new Map<string, Types.ObjectId>()

  for (const seed of instructors) {
    const email = USER_EMAIL_BY_SEED_INSTRUCTOR[seed.id]
    const user = email ? await User.findOne({ email }) : null
    if (email && !user) {
      console.warn(`  (no account for ${email} yet - run "npm run seed:users" to link it)`)
    }

    let profile =
      (user ? await Instructor.findOne({ userId: user._id }) : null) ??
      (await Instructor.findOne({ name: seed.name }))

    const fields = {
      name: seed.name,
      avatar: seed.avatar,
      headline: seed.headline,
      bio: seed.bio,
      socials: seed.socials ?? [],
    }

    if (!profile) {
      profile = await Instructor.create({ ...fields, ...(user && { userId: user._id }) })
    }

    if (user && (!user.instructorId || !user.instructorId.equals(profile._id))) {
      user.instructorId = profile._id
      await user.save()
    }
    if (user && !profile.userId) {
      profile.userId = user._id
      await profile.save()
    }

    idBySeedId.set(seed.id, profile._id)
  }

  console.log(`Instructors ready: ${instructors.length}`)
  return idBySeedId
}

async function seedCourses(instructorIdBySeedId: Map<string, Types.ObjectId>) {
  let created = 0
  let curricula = 0
  let quizzesCreated = 0

  for (const seed of courses) {
    let course = await Course.findOne({ slug: seed.slug })

    if (!course) {
      const instructorId = instructorIdBySeedId.get(seed.instructorId)
      if (!instructorId) {
        console.warn(`  Skipped "${seed.title}": unknown instructor ${seed.instructorId}`)
        continue
      }
      course = await Course.create({
        slug: seed.slug,
        title: seed.title,
        description: seed.description,
        longDescription: seed.longDescription ?? '',
        thumbnail: seed.thumbnail,
        instructorId,
        instructorName: seed.instructorName,
        categoryId: seed.categoryId,
        categoryName: seed.categoryName,
        level: seed.level,
        // Figures start at zero and are recomputed from real reviews and
        // enrollments; the rating/students values in courses.json are old
        // marketing numbers and must never be displayed as real counts.
        rating: 0,
        ratingCount: 0,
        students: 0,
        price: seed.price,
        isFree: seed.isFree,
        tags: seed.tags,
        outcomes: seed.outcomes ?? [],
        requirements: seed.requirements ?? [],
        status: 'published',
        createdAt: new Date(seed.createdAt),
      })
      created += 1
    }

    if (!(await Module.exists({ courseId: course._id }))) {
      await Module.create(curriculumFor(course._id, seed.slug))
      await recalcCourseTotals(course._id)
      curricula += 1
    }

    // Every module without a quiz gets the demo quiz for its position in the course.
    const courseQuizzes = quizzes[seed.id] ?? {}
    for (const mod of await Module.find({ courseId: course._id })) {
      const demo = courseQuizzes[String(mod.order)]
      if (mod.quizId || !demo) continue
      const quiz = await Quiz.create({
        courseId: course._id,
        moduleId: mod._id,
        title: demo.title,
        passingScore: demo.passingScore,
        questions: demo.questions,
      })
      await Module.updateOne({ _id: mod._id }, { quizId: quiz._id })
      quizzesCreated += 1
    }
  }

  console.log(`Courses: ${created} created, ${courses.length - created} already existed`)
  console.log(`Curricula created: ${curricula}`)
  console.log(`Quizzes created: ${quizzesCreated}`)
}

async function seedSiteContent() {
  for (const [key, items] of [
    ['team', team],
    ['faqs', faqs],
  ] as const) {
    const result = await SiteContent.updateOne(
      { key },
      { $setOnInsert: { key, items } },
      { upsert: true },
    )
    console.log(`Site content "${key}": ${result.upsertedCount ? 'created' : 'already existed'}`)
  }
}

/**
 * Seed reviews (adapted from the frontend's old mock reviews) plus reviewer
 * accounts and their enrollments. Insert-only: re-running creates nothing new.
 * Reviewer passwords are hashes of random values nobody knows, so these
 * accounts cannot be logged into - safe to create in production.
 */
async function seedReviews() {
  const reviewerIds: Types.ObjectId[] = []
  for (const [index, seed] of seedReviewers.entries()) {
    const email = `reviewer${index + 1}@edulearn.dev`
    let user = await User.findOne({ email })
    if (!user) {
      user = await User.create({
        name: seed.name,
        email,
        avatar: seed.avatar,
        role: 'student',
        password: await bcrypt.hash(randomBytes(32).toString('hex'), 12),
      })
    }
    reviewerIds.push(user._id)
  }

  let reviewsCreated = 0
  let enrollmentsCreated = 0

  for (const [courseIndex, seedCourse] of courses.entries()) {
    const course = await Course.findOne({ slug: seedCourse.slug })
    if (!course) continue

    // 4-6 reviews per course, rotating reviewers/templates so courses differ.
    const reviewCount = 4 + (courseIndex % 3)
    for (let j = 0; j < reviewCount; j++) {
      const userId = reviewerIds[(courseIndex + j) % reviewerIds.length]
      const template = seedReviewTemplates[(courseIndex * 2 + j) % seedReviewTemplates.length]
      // Occasionally knock a star off so averages vary between courses.
      const rating =
        (courseIndex + j) % 5 === 4 ? Math.max(3, template.rating - 1) : template.rating
      const createdAt = new Date(
        Date.parse(template.createdAt) + courseIndex * 24 * 60 * 60 * 1000,
      )

      const review = await Review.updateOne(
        { courseId: course._id, userId },
        {
          $setOnInsert: {
            courseId: course._id,
            userId,
            rating,
            title: template.title,
            body: template.body,
            // Small counts (0-3) that fit a handful of enrolled students.
            helpfulCount: (template.helpfulCount + courseIndex + j) % 4,
            createdAt,
            updatedAt: createdAt,
          },
        },
        // timestamps:false so mongoose does not replace the template dates.
        { upsert: true, timestamps: false },
      )
      reviewsCreated += review.upsertedCount

      const enrollment = await Enrollment.updateOne(
        { userId, courseId: course._id },
        { $setOnInsert: { userId, courseId: course._id, completedLessonIds: [] } },
        { upsert: true },
      )
      enrollmentsCreated += enrollment.upsertedCount
    }

    // Course rating/ratingCount always reflect the actual Review documents.
    await recomputeCourseRating(course._id)
  }

  console.log(`Reviews: ${reviewsCreated} created`)
  console.log(`Reviewer enrollments: ${enrollmentsCreated} created`)
}

/**
 * Safe to run against production: seeding inserts only what is missing and
 * never overwrites existing categories, instructors, courses, reviews or site
 * content. The two deliberate exceptions are the seed repairs (legacy
 * wrong-subject quiz questions and placeholder lesson videos, see
 * services/seedRepair.ts) and course figures, which are recomputed from real
 * reviews/enrollments by design. Unlike seed:users, it creates no account
 * with a known password. Assumes the database is already connected.
 */
export async function seedContent() {
  await seedCategories()
  const instructorIds = await seedInstructors()
  await seedCourses(instructorIds)
  await seedSiteContent()
  await seedReviews()
  await repairSeededContent()
  const courses = await recomputeAllCourseFigures()
  console.log(`Course figures recomputed from enrollments/reviews for ${courses} courses`)
}

/**
 * Startup hook: if site content or reviews have never been seeded, seed them
 * now so a fresh deploy populates itself without anyone running a script
 * against production. Seeding is insert-only, so existing data is never
 * overwritten. On every boot either way (even with seeding disabled, like
 * the course-figures recompute), seeded-data repairs run - legacy
 * wrong-subject quiz questions and placeholder lesson videos - and course
 * figures are recomputed, which also repairs inflated values left behind by
 * older seed data. Repairs are idempotent and failure-isolated (see
 * services/seedRepair.ts); server.ts also treats a startup-seeding failure
 * as non-fatal.
 */
export async function ensureSeededContentOnStartup(seedEnabled: boolean) {
  // Migration safety: courses created before the draft/published field
  // existed were public, so a missing status means published. (New
  // instructor courses are always created as drafts explicitly.)
  const migrated = await Course.updateMany(
    { status: { $exists: false } },
    { status: 'published' },
  )
  if (migrated.modifiedCount > 0) {
    console.log(
      `Marked ${migrated.modifiedCount} legacy course(s) without a status as published`,
    )
  }
  if (!seedEnabled) {
    console.log('Startup content seeding disabled (SEED_CONTENT_ON_START=false)')
  } else {
    const [siteContentCount, reviewCount] = await Promise.all([
      SiteContent.countDocuments(),
      Review.countDocuments(),
    ])
    if (siteContentCount === 0 || reviewCount === 0) {
      console.log(
        `Seeding missing site content/reviews on startup (siteContent=${siteContentCount}, reviews=${reviewCount})...`,
      )
      // seedContent() also runs the seed repairs and figure recompute.
      await seedContent()
      console.log('Startup content seeding complete')
      return
    }
    console.log('Site content and reviews already seeded; skipping startup seeding')
  }

  await repairSeededContent()
  const courses = await recomputeAllCourseFigures()
  console.log(`Course figures recomputed from enrollments/reviews for ${courses} courses`)
}

async function main() {
  await connectDB()
  await seedContent()
  await disconnectDB()
}

// Only run as a script (`npm run seed:content`), not when imported by server.ts.
const isDirectRun =
  process.argv[1] !== undefined && /seed[/\\]content\.(ts|js)$/.test(process.argv[1])

if (isDirectRun) {
  main().catch((err) => {
    console.error('Seeding failed:', err)
    process.exit(1)
  })
}
