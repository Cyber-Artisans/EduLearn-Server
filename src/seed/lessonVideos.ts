import lessonVideosJson from './data/lessonVideos.json'

/**
 * Real lesson content for the seeded courses: a subject-specific curriculum
 * (4 modules, 12 lessons per course) where every lesson links a real,
 * embeddable YouTube video from an established educational channel, with the
 * video's actual duration. Videos are third-party embeds - EduLearn does not
 * host or own them, and each lesson description credits the channel.
 * Every video id was resolved and checked embeddable (YouTube oEmbed)
 * when this data was curated.
 */
export interface SeedLessonVideo {
  title: string
  videoId: string
  videoTitle: string
  channel: string
  durationMinutes: number
  isPreview: boolean
  description: string
}

export interface SeedModuleVideos {
  title: string
  lessons: SeedLessonVideo[]
}

/** course slug -> modules (in order) -> lessons (in order) */
export const seedLessonVideos = lessonVideosJson as unknown as Record<
  string,
  SeedModuleVideos[]
>

export function seedVideoUrl(lesson: SeedLessonVideo): string {
  return `https://www.youtube.com/watch?v=${lesson.videoId}`
}

/**
 * The generic outline every seeded course used before real lesson content:
 * identical module/lesson titles for all 12 courses, each lesson pointing
 * at a ~10-second stock placeholder clip. Boot repair uses these titles
 * (plus the placeholder URL) as the fingerprint of untouched seed data, so
 * instructor-edited lessons are never overwritten.
 */
export const LEGACY_GENERIC_MODULE_TITLES = [
  'Introduction & Setup',
  'Core Fundamentals',
  'Advanced Patterns',
  'Wrap-up & Next Steps',
]

export const LEGACY_GENERIC_LESSON_TITLES: string[][] = [
  ['Welcome and course overview', 'Installing the tools', 'Your first project'],
  ['Core concepts explained', 'Hands-on practice', 'Common pitfalls', 'Mini project'],
  ['Advanced techniques', 'Performance and scaling', 'Real-world case study'],
  ['Putting it all together', 'Where to go from here'],
]
