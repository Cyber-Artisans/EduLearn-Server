// EduLearn Assistant: a course advisor grounded in the real published
// catalog. Gemini answers when GEMINI_API_KEY is configured; otherwise (or
// on any Gemini failure) a deterministic fallback answers from the same real
// courses, so the endpoint never breaks because of the AI provider. The key
// stays on the server and is never sent to the browser.

export interface AssistantCourse {
  slug: string
  title: string
  description: string
  instructorName: string
  categoryName: string
  level: string
  rating: number
  ratingCount: number
  students: number
  lessonCount: number
  durationHours: number
  price: number
  isFree: boolean
  tags: string[]
}

export interface AssistantCategory {
  name: string
}

export interface AssistantHistoryEntry {
  role: 'user' | 'assistant'
  content: string
}

export interface AssistantResult {
  reply: string
  source: 'gemini' | 'fallback'
  courses: {
    slug: string
    title: string
    categoryName: string
    level: string
    price: number
    isFree: boolean
    rating: number
    lessonCount: number
    durationHours: number
    path: string
  }[]
}

const SITE_FACTS = [
  'EduLearn is an online learning platform. Visitors can browse the catalog at /courses and categories at /categories without an account.',
  'To enroll, create a free account, open a course page, and use the Enroll button. Enrolled courses appear in the student dashboard with lesson progress tracking.',
  'Each course is split into modules and lessons with videos. The first lessons of seeded courses are free previews that anyone can watch from the course page.',
  'Modules have quizzes that are graded on the server; students can see their scores in the player.',
  'When a student completes a course, EduLearn issues a certificate with a verifiable code.',
  'Signed-in students can save courses to a wishlist and leave a review on courses they are enrolled in.',
  'Instructors can create courses from the instructor dashboard. New courses start as private drafts and can be published once they have at least one lesson; drafts are not visible in the public catalog.',
  'Public instructor profiles are listed at /instructors.',
].join('\n')

export function priceLabel(course: Pick<AssistantCourse, 'price' | 'isFree'>): string {
  return course.isFree || course.price <= 0 ? 'Free' : `$${course.price.toFixed(2)}`
}

function courseLine(course: AssistantCourse): string {
  return [
    `- ${course.title}`,
    `link /courses/${course.slug}`,
    course.categoryName,
    course.level,
    priceLabel(course),
    `rating ${course.rating.toFixed(1)} (${course.ratingCount} reviews)`,
    `${course.students} students`,
    `${course.lessonCount} lessons`,
    `${course.durationHours.toFixed(1)} hours`,
    `by ${course.instructorName}`,
    course.description,
  ].join(' | ')
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'want', 'learn', 'learning', 'course', 'courses',
  'please', 'show', 'find', 'give', 'about', 'that', 'this', 'from', 'have',
  'what', 'which', 'should', 'take', 'best', 'good', 'recommend', 'suggest',
  'under', 'below', 'within', 'budget', 'price', 'cost', 'much', 'many',
])

export function parseBudget(message: string): number | null {
  const match =
    message.match(
      /(?:budget|under|below|within|max(?:imum)?|up\s*to|less\s+than|around)\s*(?:of\s*)?\$?\s*([\d,]+(?:\.\d+)?)/i,
    ) || message.match(/\$\s*([\d,]+(?:\.\d+)?)/)
  if (!match) return null
  const budget = Number.parseFloat(match[1].replace(/,/g, ''))
  return Number.isFinite(budget) && budget > 0 ? budget : null
}

function scoreCourse(course: AssistantCourse, words: string[]): number {
  const title = course.title.toLowerCase()
  const category = course.categoryName.toLowerCase()
  const tags = course.tags.join(' ').toLowerCase()
  const description = course.description.toLowerCase()
  let score = 0
  for (const word of words) {
    if (title.includes(word)) score += 5
    if (category.includes(word)) score += 4
    if (tags.includes(word)) score += 3
    if (description.includes(word)) score += 1
  }
  return score
}

/** Rank real published courses against the message (keywords/budget/level). */
export function matchCourses(
  all: AssistantCourse[],
  message: string,
): { courses: AssistantCourse[]; budget: number | null } {
  const budget = parseBudget(message)
  const wantsFree = /\bfree\b/i.test(message)
  const level = /\bbeginner\b/i.test(message)
    ? 'Beginner'
    : /\bintermediate\b/i.test(message)
      ? 'Intermediate'
      : /\badvanced\b/i.test(message)
        ? 'Advanced'
        : null
  const words = message
    .toLowerCase()
    .replace(/[^a-z0-9+#. ]/g, ' ')
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))

  const scored = all
    .map((course) => ({ course, score: scoreCourse(course, words) }))
    .filter(({ course, score }) => {
      if (score === 0) return false
      if (wantsFree && !course.isFree && course.price > 0) return false
      if (budget !== null && !course.isFree && course.price > budget) return false
      if (level && course.level !== level) return false
      return true
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.course.rating - a.course.rating ||
        b.course.students - a.course.students,
    )

  if (scored.length > 0) {
    return { courses: scored.slice(0, 3).map(({ course }) => course), budget }
  }

  // No keyword match: respect an explicit budget/free/level ask if possible,
  // otherwise surface the highest-rated real courses.
  let pool = all.filter((course) => {
    if (wantsFree && !course.isFree && course.price > 0) return false
    if (budget !== null && !course.isFree && course.price > budget) return false
    if (level && course.level !== level) return false
    return true
  })
  if (pool.length === 0) pool = [...all]
  pool.sort((a, b) => b.rating - a.rating || b.students - a.students)
  return { courses: pool.slice(0, 3), budget }
}

const FAQ_RULES: { pattern: RegExp; answer: string }[] = [
  {
    pattern: /certificate|certification/i,
    answer:
      'Yes — when you complete a course on EduLearn, you get a certificate with a verifiable code. Your certificates live in your student dashboard, and anyone can check a code on the certificate verification page.',
  },
  {
    pattern: /quiz|exam|test/i,
    answer:
      'Courses are split into modules, and modules have quizzes that are graded on the server, so your score is saved with your progress in the course player.',
  },
  {
    pattern: /wishlist|save.*course|bookmark/i,
    answer:
      'You can save courses to your wishlist with the heart/bookmark button on a course. If you browse as a guest first, your saved courses merge into your account when you sign in.',
  },
  {
    pattern: /teach|instructor|publish|create.*course|sell/i,
    answer:
      'Instructors can create courses from the instructor dashboard. A new course starts as a private draft — only you can see it — and you can publish it once it has at least one lesson. Published courses appear in the public catalog and on your public instructor profile at /instructors.',
  },
  {
    pattern: /enroll|sign\s?up|register|get started|how.*start|join/i,
    answer:
      'Getting started is simple: create a free account, open a course page from /courses, and use the Enroll button. The course then appears in your student dashboard, where your lesson progress, quiz scores, and certificates are tracked. The first lessons of seeded courses are free previews, so you can watch before enrolling.',
  },
]

export function fallbackReply(
  matched: AssistantCourse[],
  budget: number | null,
  message: string,
  categories: AssistantCategory[],
): string {
  for (const rule of FAQ_RULES) {
    if (rule.pattern.test(message)) return rule.answer
  }

  if (matched.length === 0) {
    const names = categories.map((category) => category.name).join(', ')
    return `I could not find a published course matching that just now. Our current categories are: ${names}. Tell me a topic, your level, or a budget and I will suggest real courses, or browse everything at /courses.`
  }

  const lines = matched.map(
    (course, index) =>
      `${index + 1}. ${course.title} — ${course.categoryName}, ${course.level}, ${priceLabel(course)}, rated ${course.rating.toFixed(1)} from ${course.ratingCount} reviews, ${course.lessonCount} lessons (${course.durationHours.toFixed(1)} hours) by ${course.instructorName}. /courses/${course.slug}`,
  )
  const budgetNote =
    budget !== null ? `\nI kept your budget of about $${budget.toFixed(2)} in mind.` : ''
  return `Here are real EduLearn courses that could fit:\n${lines.join('\n')}${budgetNote}\nOpen a course page to watch the free preview lessons and enroll. Tell me your goal or level and I can narrow this down.`
}

export function buildSystemPrompt(
  catalogue: AssistantCourse[],
  categories: AssistantCategory[],
  budget: number | null,
): string {
  return [
    'You are the EduLearn Assistant for EduLearn, an online learning platform.',
    'Recommend ONLY from the real published courses listed below. Never invent a course, price, rating, lesson count, instructor, or link.',
    'Always quote the exact price from the list (say Free when the price is Free) and include the course link exactly as given, like /courses/react-typescript-masterclass.',
    'Respect the budget honestly: never claim a course above the stated budget fits it; prefer courses within budget and say so when the closest match is over.',
    'Answer questions about how EduLearn works using only the site facts below. If you do not know, say so and point to /courses or the contact page instead of guessing.',
    'Be warm and concise. Recommend at most 3 courses and briefly say why each fits.',
    'Write plain text only — no markdown, no asterisks, no bold, no headings. Use simple numbered lines.',
    budget !== null ? `The user mentioned a budget of about $${budget.toFixed(2)}.` : '',
    '',
    'Site facts:',
    SITE_FACTS,
    '',
    `Categories: ${categories.map((category) => category.name).join(', ')}`,
    '',
    'Real published courses currently available:',
    catalogue.map(courseLine).join('\n'),
  ]
    .filter(Boolean)
    .join('\n')
}

type FetchFn = typeof fetch

let geminiConfigLogged = false

export async function geminiReply(
  message: string,
  history: AssistantHistoryEntry[],
  catalogue: AssistantCourse[],
  categories: AssistantCategory[],
  budget: number | null,
  options: { apiKey?: string; model?: string; fetchFn?: FetchFn } = {},
): Promise<string | null> {
  const apiKey = options.apiKey?.trim()
  if (!geminiConfigLogged) {
    geminiConfigLogged = true
    console.log(
      'EduLearn Assistant: GEMINI_API_KEY',
      apiKey ? 'configured' : 'not configured (using catalog fallback)',
    )
  }
  if (!apiKey) return null
  const fetchFn = options.fetchFn ?? fetch
  // Try the configured model first, then current stable models — older
  // model names get retired for new API keys and return 404.
  const models = [
    options.model,
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
    'gemini-flash-latest',
  ].filter(
    (model, index, list): model is string =>
      Boolean(model?.trim()) && list.indexOf(model) === index,
  )

  const contents = [
    ...history.slice(-10).map((entry) => ({
      role: entry.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: entry.content }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ]

  for (const model of models) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 20000)
    try {
      const response = await fetchFn(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.trim())}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: buildSystemPrompt(catalogue, categories, budget) }],
            },
            contents,
            generationConfig: { temperature: 0.6, maxOutputTokens: 700 },
          }),
          signal: controller.signal,
        },
      )
      if (!response.ok) {
        const errorBody = await response.text().catch(() => '')
        console.error(
          'Gemini API error:',
          model,
          response.status,
          errorBody.slice(0, 500),
        )
        continue
      }
      const data = (await response.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[]
      }
      const text = data.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? '')
        .join('')
        .trim()
      if (text) return text
    } catch (error) {
      console.error('Gemini request failed:', model, error)
    } finally {
      clearTimeout(timeout)
    }
  }
  return null
}

export async function chatWithAssistant(
  message: string,
  history: AssistantHistoryEntry[],
  allCourses: AssistantCourse[],
  categories: AssistantCategory[],
  options: { apiKey?: string; model?: string; fetchFn?: FetchFn } = {},
): Promise<AssistantResult> {
  const { courses: matched, budget } = matchCourses(allCourses, message)

  // Grounding catalogue: matched courses first, then fill with the rest of
  // the published catalog (small today; capped so the prompt stays bounded).
  const seen = new Set(matched.map((course) => course.slug))
  const catalogue = [
    ...matched,
    ...allCourses.filter((course) => !seen.has(course.slug)),
  ].slice(0, 30)

  const aiText = await geminiReply(
    message,
    history,
    catalogue,
    categories,
    budget,
    options,
  )

  return {
    reply: aiText ?? fallbackReply(matched, budget, message, categories),
    source: aiText ? 'gemini' : 'fallback',
    courses: matched.map((course) => ({
      slug: course.slug,
      title: course.title,
      categoryName: course.categoryName,
      level: course.level,
      price: course.price,
      isFree: course.isFree,
      rating: course.rating,
      lessonCount: course.lessonCount,
      durationHours: course.durationHours,
      path: `/courses/${course.slug}`,
    })),
  }
}
