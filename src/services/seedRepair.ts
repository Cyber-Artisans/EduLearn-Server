import { createHash } from 'node:crypto'
import { Course } from '../models/Course'
import { Module } from '../models/Module'
import { Quiz, type IQuizQuestion } from '../models/Quiz'
import coursesJson from '../seed/data/courses.json'
import quizzesJson from '../seed/data/quizzes.json'
import {
  LEGACY_GENERIC_LESSON_TITLES,
  LEGACY_GENERIC_MODULE_TITLES,
  seedLessonVideos,
  seedVideoUrl,
} from '../seed/lessonVideos'
import { recalcCourseTotals } from './curriculum'

/**
 * Boot-time repairs for seeded demo content.
 *
 * Two kinds of seeded data were wrong in ways a fresh seed cannot fix,
 * because seeding is insert-only and production already has the old rows:
 *
 * 1. Quizzes: the old seed drew every course's questions from a small
 *    per-category pool, so e.g. JavaScript Fundamentals, Flutter, and
 *    Node.js all asked React/JSX/useState questions. quizzes.json now has
 *    subject-matched questions per course; quizzes still holding the exact
 *    old seed questions are rewritten in place (same quiz/module/course ids,
 *    title and passing score preserved).
 * 2. Lesson videos: seeded lessons all shared a generic outline (identical
 *    titles in every course) pointing at a ~10-second stock placeholder
 *    clip. Lessons still carrying that placeholder URL and the generic
 *    title for their position are upgraded in place to the curated
 *    subject-specific lesson (real third-party YouTube embed, actual
 *    duration, credited description; see seed/lessonVideos.ts), generic
 *    module titles are renamed to match, and course totals recomputed.
 *    Any placeholder lesson that cannot be matched (e.g. an instructor
 *    course reusing the stock clip) keeps the placeholder's real duration
 *    (0.2 minutes) instead of an invented lesson length.
 *
 * All repairs are idempotent (a second boot changes nothing) and narrowly
 * scoped so instructor-edited content is never overwritten: a quiz is only
 * touched when its questions exactly match a legacy seed template, and a
 * lesson only when it still uses the seeded placeholder video URL, has no
 * uploaded video, and still has the generic seed title for its position.
 */

/** The stock preview video every seeded lesson points at (~10 seconds). */
export const SEEDED_PLACEHOLDER_VIDEO_URL = 'https://www.w3schools.com/html/mov_bbb.mp4'
const SEEDED_PLACEHOLDER_VIDEO_PATTERN = /w3schools\.com\/html\/mov_bbb\.mp4(?:[?#].*)?$/i

/**
 * Honest length of the placeholder preview, in the same unit the API has
 * always used (`lesson.durationMinutes`, numeric). 0.2 min = 12 seconds,
 * approximately the stock clip's length.
 */
export const SEEDED_PLACEHOLDER_DURATION_MINUTES = 0.2

interface SeedQuizQuestion {
  question: string
  options: string[]
  correctIndex: number
  explanation: string
}

// course seed id -> module order -> quiz (same shape seed/content.ts uses)
const seedQuizzes = quizzesJson as unknown as Record<
  string,
  Record<string, { title: string; passingScore: number; questions: SeedQuizQuestion[] }>
>
const seedCourseIdBySlug = new Map(
  (coursesJson as unknown as { id: string; slug: string }[]).map((c) => [c.slug, c.id]),
)

/**
 * SHA-256 fingerprints of every question set the pre-fix quizzes.json could
 * produce (5 category pools x 4 module rotations = 20 distinct sets),
 * computed over the canonical JSON of the questions array (keys sorted:
 * correctIndex, explanation, options, question). Matching a fingerprint
 * means the quiz is byte-for-byte the old seed template, so an
 * instructor-edited quiz can never match by accident.
 */
const LEGACY_QUIZ_FINGERPRINTS = new Set([
  '0801547804d5448bb271ff9ffc8ea9f58dfd4e060d1704855b040e1dbb8cd201',
  '1a7b836aeab97477769e787d83de91097ce3a22bf50527d0f3db6c204fbcf352',
  '34918871c3fc21c8ddb5c4ce9081de5381bfc880321d9c189f8d7b7779d07615',
  '351d17cf544e147a03c7df108acafea8b2ebd3fcec21549d32b7f9780f1d8fd6',
  '63772ab312a3ed34115dd21a13ae319907bfa161531ffa2dcc0ede332ed4338e',
  '69b5f47013f898b508e7061419e78c7ef844ed50b75d66592e761920e4ea6127',
  '6f8ae46b5a3966cfe6e8d1119d1775448b7cfce487f498d2086f92ee6f9736d7',
  '794f803a5231b3285786f3a3a9f3cc385f26e0a6da200304e36d32a177f1ea1e',
  '81ce641c4bfbf19a23715544d87576b13d4f1171f344123e795cbaa6ae3fb913',
  'a184ce7a195095c7d69851139c263d437fc079d786f64b6f10d59ccc8b4566b4',
  'a8dd306f5c734e8f126bdf59f83bac15f84daae36028b3fcf168adefd74819b6',
  'b90d10cafaf6385dec67e24a7b146275f93cb2f065537005fc142624f3a7f66f',
  'ba32afddca5ecca4e8f110b251e279beb576574958386e5c1bf379887e6fe6bd',
  'bd79ab2671c1fe630d66d893a372241ff0f7a23044fddff53e7ad9e16e79be0d',
  'c82c764d107e29873adb1aad6112ce4e867e939eb59581e5454abe83e35c4496',
  'ccda0dceea8cc721ddd2210dc3e23892187223b529e4b45ef1ed1a912635873c',
  'dfde780e13c2d65e396a84b06751650e4a85b4280b565b828029815fb6344eb2',
  'f3b5c383e15bea086768614afd52d4f55018ad181842517a033ec0ccad6c3370',
  'f52f8c4e35afca2a316a0763a4e9480a0cb3622f0889f30d9176148719a9572d',
  'f8eb25ac1aa8601a5caefc1f3bc01df0d8f90c121552a8f511c11a2ee79716cc',
])

function quizFingerprint(questions: readonly SeedQuizQuestion[]): string {
  // Keys are written in sorted order so JSON.stringify is canonical.
  const canonical = JSON.stringify(
    questions.map((q) => ({
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      options: [...q.options],
      question: q.question,
    })),
  )
  return createHash('sha256').update(canonical, 'utf8').digest('hex')
}

/**
 * Replace legacy-template quiz questions with the subject-matched seed
 * questions for that course/module. Quiz attempts reference the quiz id and
 * store their own score/passed (plus answers by question index), so
 * repairing in place keeps attempt history and scores intact; only the
 * stored answer indexes would read differently against the new questions,
 * which is why this is done regardless of existing attempts instead of
 * leaving wrong-subject questions in place.
 */
async function repairSeededQuizzes(): Promise<number> {
  const seededCourses = await Course.find(
    { slug: { $in: [...seedCourseIdBySlug.keys()] } },
    { _id: 1, slug: 1 },
  ).lean()
  if (seededCourses.length === 0) return 0

  const seedIdByCourseId = new Map(
    seededCourses.map((c) => [c._id.toString(), seedCourseIdBySlug.get(c.slug)]),
  )
  const modules = await Module.find(
    { courseId: { $in: seededCourses.map((c) => c._id) } },
    { _id: 1, order: 1 },
  ).lean()
  const orderByModuleId = new Map(modules.map((m) => [m._id.toString(), m.order]))

  const quizzes = await Quiz.find({
    courseId: { $in: seededCourses.map((c) => c._id) },
  })

  let repaired = 0
  for (const quiz of quizzes) {
    if (!LEGACY_QUIZ_FINGERPRINTS.has(quizFingerprint(quiz.questions))) continue

    const seedId = seedIdByCourseId.get(quiz.courseId.toString())
    const order = orderByModuleId.get(quiz.moduleId.toString())
    const replacement =
      seedId && order ? seedQuizzes[seedId]?.[String(order)]?.questions : undefined
    if (!replacement) {
      console.warn(
        `Seed repair: quiz ${quiz.id} holds legacy seed questions but no ` +
          `replacement is known (course seed id=${seedId ?? '?'}, module order=${order ?? '?'}); leaving it unchanged`,
      )
      continue
    }

    // Keep the existing question subdocument ids (positionally) so nothing
    // referencing a question id breaks; title/passingScore are untouched.
    const questions: IQuizQuestion[] = replacement.map((q, i) => ({
      ...(quiz.questions[i] && { _id: quiz.questions[i]._id }),
      question: q.question,
      options: [...q.options],
      correctIndex: q.correctIndex,
      explanation: q.explanation,
    })) as IQuizQuestion[]
    quiz.set('questions', questions)
    await quiz.save()
    repaired += 1
  }
  return repaired
}

const LEGACY_PLACEHOLDER_RESOURCES = [
  { label: 'Lesson slides', url: '#' },
  { label: 'Starter code', url: '#' },
]

/**
 * Upgrade untouched seeded lessons (stock placeholder URL + generic title
 * for their course/module/lesson position, no uploaded video) to the
 * curated real lesson video for that position. Module titles are renamed
 * only while they still hold the generic seed title. Lesson subdocument
 * ids are preserved, so enrollment progress referencing them stays valid.
 * Returns how many lessons were upgraded; course totals are recomputed by
 * repairPlaceholderLessonDurations, which runs after this.
 */
async function repairPlaceholderLessonVideos(): Promise<number> {
  const seededCourses = await Course.find(
    { slug: { $in: Object.keys(seedLessonVideos) } },
    { _id: 1, slug: 1 },
  ).lean()
  if (seededCourses.length === 0) return 0
  const slugByCourseId = new Map(seededCourses.map((c) => [c._id.toString(), c.slug]))

  const modules = await Module.find({
    courseId: { $in: seededCourses.map((c) => c._id) },
  })

  let repaired = 0
  for (const mod of modules) {
    const slug = slugByCourseId.get(mod.courseId.toString())
    const curatedModule = slug ? seedLessonVideos[slug]?.[mod.order - 1] : undefined
    if (!curatedModule) continue

    let changed = false
    if (mod.title === LEGACY_GENERIC_MODULE_TITLES[mod.order - 1]) {
      mod.title = curatedModule.title
      changed = true
    }
    mod.lessons.forEach((lesson, index) => {
      if (lesson.video) return
      if (!lesson.videoUrl || !SEEDED_PLACEHOLDER_VIDEO_PATTERN.test(lesson.videoUrl)) {
        return
      }
      // An edited title means an instructor touched this lesson; leave it.
      if (lesson.title !== LEGACY_GENERIC_LESSON_TITLES[mod.order - 1]?.[index]) return
      const curated = curatedModule.lessons[index]
      if (!curated) return

      lesson.title = curated.title
      lesson.durationMinutes = curated.durationMinutes
      lesson.isPreview = curated.isPreview
      lesson.description = curated.description
      lesson.videoUrl = seedVideoUrl(curated)
      // Drop the fake '#' resource links the old seed attached.
      if (
        lesson.resources.length === LEGACY_PLACEHOLDER_RESOURCES.length &&
        lesson.resources.every(
          (r, i) =>
            r.label === LEGACY_PLACEHOLDER_RESOURCES[i].label &&
            r.url === LEGACY_PLACEHOLDER_RESOURCES[i].url,
        )
      ) {
        lesson.resources = []
      }
      repaired += 1
      changed = true
    })
    if (changed) await mod.save()
  }
  return repaired
}

/**
 * Set any remaining seeded placeholder lessons to the preview clip's real
 * duration, then recompute lessonCount/durationHours for every seeded
 * course (and any other course whose lessons were repaired) from its
 * current curriculum.
 */
async function repairPlaceholderLessonDurations(): Promise<{
  lessonsRepaired: number
  coursesRecalculated: number
}> {
  const modules = await Module.find({
    'lessons.videoUrl': SEEDED_PLACEHOLDER_VIDEO_PATTERN,
  })

  const affectedCourseIds = new Set<string>()
  let lessonsRepaired = 0
  for (const mod of modules) {
    let changed = false
    for (const lesson of mod.lessons) {
      // An uploaded video is real content with a real duration; never touch it.
      if (lesson.video) continue
      if (!lesson.videoUrl || !SEEDED_PLACEHOLDER_VIDEO_PATTERN.test(lesson.videoUrl)) {
        continue
      }
      if (lesson.durationMinutes !== SEEDED_PLACEHOLDER_DURATION_MINUTES) {
        lesson.durationMinutes = SEEDED_PLACEHOLDER_DURATION_MINUTES
        lessonsRepaired += 1
        changed = true
      }
    }
    if (changed) {
      await mod.save()
      affectedCourseIds.add(mod.courseId.toString())
    }
  }

  // Course totals are derived from the curriculum, so recomputing them for
  // seeded courses on every boot is safe even if an instructor edited the
  // lessons: it only makes lessonCount/durationHours match those lessons.
  const seededCourses = await Course.find(
    { slug: { $in: [...seedCourseIdBySlug.keys()] } },
    { _id: 1 },
  ).lean()
  for (const course of seededCourses) affectedCourseIds.add(course._id.toString())

  for (const courseId of affectedCourseIds) {
    const course = await Course.findById(courseId, { _id: 1 }).lean()
    if (course) await recalcCourseTotals(course._id)
  }

  return { lessonsRepaired, coursesRecalculated: affectedCourseIds.size }
}

export interface SeedRepairResult {
  quizzesRepaired: number
  videoLessonsRepaired: number
  lessonsRepaired: number
  coursesRecalculated: number
}

/**
 * Run all repairs. Each part is isolated: a failure is logged and reported
 * as zero repairs for that part instead of taking the API down or blocking
 * the other repairs. Video repair runs before the duration repair so
 * upgraded lessons keep their real durations; the duration repair then
 * recomputes course totals for every seeded course.
 */
export async function repairSeededContent(): Promise<SeedRepairResult> {
  let quizzesRepaired = 0
  let videoLessonsRepaired = 0
  let lessonsRepaired = 0
  let coursesRecalculated = 0

  try {
    quizzesRepaired = await repairSeededQuizzes()
  } catch (err) {
    console.error('Seed repair: quiz repair failed (continuing):', err)
  }

  try {
    videoLessonsRepaired = await repairPlaceholderLessonVideos()
  } catch (err) {
    console.error('Seed repair: lesson video repair failed (continuing):', err)
  }

  try {
    ;({ lessonsRepaired, coursesRecalculated } =
      await repairPlaceholderLessonDurations())
  } catch (err) {
    console.error('Seed repair: lesson duration repair failed (continuing):', err)
  }

  console.log(
    `Seed repair: ${quizzesRepaired} legacy quiz(zes) rewritten, ` +
      `${videoLessonsRepaired} placeholder lesson(s) upgraded to real videos, ` +
      `${lessonsRepaired} placeholder lesson duration(s) corrected, ` +
      `totals recomputed for ${coursesRecalculated} course(s)`,
  )
  return { quizzesRepaired, videoLessonsRepaired, lessonsRepaired, coursesRecalculated }
}
