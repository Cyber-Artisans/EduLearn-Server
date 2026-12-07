import type { Types } from 'mongoose'
import { connectDB, disconnectDB } from '../config/db'
import { env } from '../config/env'
import { Category } from '../models/Category'
import { Course } from '../models/Course'
import { Instructor } from '../models/Instructor'
import { Module } from '../models/Module'
import { Quiz } from '../models/Quiz'
import { User } from '../models/User'
import { recalcCourseTotals } from '../services/curriculum'
import categoriesJson from './data/categories.json'
import coursesJson from './data/courses.json'
import instructorsJson from './data/instructors.json'
import quizzesJson from './data/quizzes.json'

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

const categories = categoriesJson as unknown as SeedCategory[]
const instructors = instructorsJson as unknown as SeedInstructor[]
const courses = coursesJson as unknown as SeedCourse[]
// course seed id -> module order -> quiz
const quizzes = quizzesJson as unknown as Record<string, Record<string, SeedQuiz>>

// The demo instructor account becomes Sarah Chen, so logging in shows her courses.
const USER_EMAIL_BY_SEED_INSTRUCTOR: Record<string, string> = {
  'i-001': 'instructor@edulearn.dev',
}

const PLACEHOLDER_VIDEO = 'https://www.w3schools.com/html/mov_bbb.mp4'

function lesson(title: string, durationMinutes: number, isPreview = false) {
  return {
    title,
    durationMinutes,
    isPreview,
    description: `In this lesson we cover ${title.toLowerCase()}. By the end you'll have a working example you can build on.`,
    videoUrl: PLACEHOLDER_VIDEO,
    resources: [
      { label: 'Lesson slides', url: '#' },
      { label: 'Starter code', url: '#' },
    ],
  }
}

// The same four-module outline the frontend generates for every mock course.
function curriculumFor(courseId: Types.ObjectId) {
  const outline = [
    {
      title: 'Introduction & Setup',
      lessons: [
        lesson('Welcome and course overview', 6, true),
        lesson('Installing the tools', 9, true),
        lesson('Your first project', 14),
      ],
    },
    {
      title: 'Core Fundamentals',
      lessons: [
        lesson('Core concepts explained', 18),
        lesson('Hands-on practice', 22),
        lesson('Common pitfalls', 12),
        lesson('Mini project', 26),
      ],
    },
    {
      title: 'Advanced Patterns',
      lessons: [
        lesson('Advanced techniques', 24),
        lesson('Performance and scaling', 19),
        lesson('Real-world case study', 28),
      ],
    },
    {
      title: 'Wrap-up & Next Steps',
      lessons: [lesson('Putting it all together', 16), lesson('Where to go from here', 10)],
    },
  ]
  return outline.map((m, i) => ({ courseId, order: i + 1, ...m }))
}

async function seedCategories() {
  for (const [index, c] of categories.entries()) {
    await Category.updateOne(
      { _id: c.id },
      { $set: { name: c.name, icon: c.icon, color: c.color, order: index } },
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

    if (profile) {
      profile.set(fields)
      await profile.save()
    } else {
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
        rating: seed.rating,
        ratingCount: seed.ratingCount,
        students: seed.students,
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
      await Module.create(curriculumFor(course._id))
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

async function main() {
  if (env.NODE_ENV === 'production') {
    console.error('Refusing to load demo content in production.')
    process.exit(1)
  }

  await connectDB()
  await seedCategories()
  const instructorIds = await seedInstructors()
  await seedCourses(instructorIds)
  await disconnectDB()
}

main().catch((err) => {
  console.error('Seeding failed:', err)
  process.exit(1)
})
