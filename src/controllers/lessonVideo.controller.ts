import type { Request, RequestHandler, Response } from 'express'
import { Types } from 'mongoose'
import { currentUser } from '../middleware/auth'
import { Course, toPublicCourse, type CourseDoc } from '../models/Course'
import { Module, toPublicModule, type ILesson, type ModuleDoc } from '../models/Module'
import {
  createVideoUploadSignature,
  deleteVideoAsset,
  fetchUploadedVideo,
} from '../services/cloudinary'
import { isCourseOwner, recalcCourseTotals } from '../services/curriculum'
import { ApiError } from '../utils/ApiError'
import { isObjectId } from '../utils/ids'
import { confirmVideoSchema } from '../validators/video.validators'

interface LessonContext {
  course: CourseDoc
  mod: ModuleDoc
  lesson: ILesson
  lessonId: string
}

/** The lesson in the URL, if it exists and belongs to a course the user manages. */
async function loadManageableLesson(req: Request): Promise<LessonContext> {
  const courseId = String(req.params.courseId)
  const lessonId = String(req.params.lessonId)
  if (!isObjectId(courseId) || !isObjectId(lessonId)) {
    throw new ApiError(404, 'Lesson not found.')
  }

  const course = await Course.findById(courseId)
  if (!course) throw new ApiError(404, 'Course not found.')
  if (!isCourseOwner(currentUser(req), course)) {
    throw new ApiError(403, 'You can only manage your own courses.')
  }

  const mod = await Module.findOne({
    courseId: course._id,
    'lessons._id': new Types.ObjectId(lessonId),
  })
  const lesson = mod?.lessons.find((l) => l._id.toString() === lessonId)
  if (!mod || !lesson) {
    throw new ApiError(404, 'Lesson not found. Wait for the curriculum to save, then try again.')
  }
  return { course, mod, lesson, lessonId }
}

function lessonFilter(lessonId: string) {
  return { arrayFilters: [{ 'l._id': new Types.ObjectId(lessonId) }] }
}

/** Sends back the lesson and course as they are now (the owner sees the playback link). */
async function respondWithLesson(
  res: Response,
  ctx: Pick<LessonContext, 'course' | 'mod' | 'lessonId'>,
): Promise<void> {
  const [mod, course] = await Promise.all([
    Module.findById(ctx.mod._id),
    Course.findById(ctx.course._id),
  ])
  const lesson = mod
    ? toPublicModule(mod, () => true).lessons.find((l) => l.id === ctx.lessonId)
    : undefined
  if (!lesson || !course) throw new ApiError(404, 'Lesson not found.')

  res.json({ success: true, data: { lesson, course: toPublicCourse(course) } })
}

/** Step 1: permission for the browser to upload this lesson's video. */
export const createUploadSignature: RequestHandler = async (req, res) => {
  const { lessonId } = await loadManageableLesson(req)
  res.json({ success: true, data: createVideoUploadSignature(lessonId) })
}

/** Step 2: the browser finished uploading - verify it and attach it to the lesson. */
export const confirmUpload: RequestHandler = async (req, res) => {
  const { durationSeconds: reported } = confirmVideoSchema.parse(req.body)
  const ctx = await loadManageableLesson(req)

  const uploaded = await fetchUploadedVideo(ctx.lessonId)
  const seconds = uploaded.durationSeconds ?? reported

  const video = {
    publicId: uploaded.publicId,
    version: uploaded.version,
    format: uploaded.format,
    bytes: uploaded.bytes,
    ...(seconds !== undefined ? { durationSeconds: seconds } : {}),
    uploadedAt: new Date(),
  }
  const set: Record<string, unknown> = { 'lessons.$[l].video': video }
  // The real length replaces whatever the instructor typed.
  if (seconds !== undefined) {
    set['lessons.$[l].durationMinutes'] = Math.max(1, Math.round(seconds / 60))
  }

  await Module.updateOne(
    { _id: ctx.mod._id },
    // A real upload replaces any old placeholder link.
    { $set: set, $unset: { 'lessons.$[l].videoUrl': '' } },
    lessonFilter(ctx.lessonId),
  )
  await recalcCourseTotals(ctx.course._id)

  await respondWithLesson(res, ctx)
}

export const removeVideo: RequestHandler = async (req, res) => {
  const ctx = await loadManageableLesson(req)

  if (ctx.lesson.video) await deleteVideoAsset(ctx.lesson.video.publicId)

  await Module.updateOne(
    { _id: ctx.mod._id },
    { $unset: { 'lessons.$[l].video': '', 'lessons.$[l].videoUrl': '' } },
    lessonFilter(ctx.lessonId),
  )

  await respondWithLesson(res, ctx)
}
