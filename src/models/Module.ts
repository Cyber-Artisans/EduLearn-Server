import { Schema, model, type HydratedDocument, type Types } from 'mongoose'
import { videoPlaybackUrl } from '../services/cloudinary'

export interface ILessonResource {
  label: string
  url: string
}

/** A video stored privately on Cloudinary (one per lesson). */
export interface ILessonVideo {
  publicId: string
  version: number
  format: string
  bytes: number
  durationSeconds?: number
  uploadedAt: Date
}

export interface ILesson {
  _id: Types.ObjectId
  title: string
  durationMinutes: number
  isPreview: boolean
  description: string
  /**
   * Direct video link (used by the seed data for now). The media step replaces this with
   * a Cloudinary asset served through a protected endpoint. Never sent to a browser
   * unless that viewer is allowed to watch the lesson.
   */
  videoUrl?: string
  /** The uploaded video. Takes priority over `videoUrl`. */
  video?: ILessonVideo
  resources: ILessonResource[]
}

export interface IModule {
  courseId: Types.ObjectId
  title: string
  order: number
  lessons: ILesson[]
  /** Linked by the quizzes feature. */
  quizId?: Types.ObjectId
  createdAt: Date
  updatedAt: Date
}

const resourceSchema = new Schema<ILessonResource>(
  {
    label: { type: String, required: true, trim: true, maxlength: 80 },
    url: { type: String, required: true, trim: true },
  },
  { _id: false },
)

const videoSchema = new Schema<ILessonVideo>(
  {
    publicId: { type: String, required: true },
    version: { type: Number, required: true },
    format: { type: String, required: true },
    bytes: { type: Number, default: 0 },
    durationSeconds: { type: Number },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false },
)

const lessonSchema = new Schema<ILesson>({
  title: { type: String, required: true, trim: true, maxlength: 150 },
  durationMinutes: { type: Number, default: 0, min: 0 },
  isPreview: { type: Boolean, default: false },
  description: { type: String, default: '', maxlength: 2000 },
  videoUrl: { type: String },
  video: { type: videoSchema },
  resources: { type: [resourceSchema], default: [] },
})

const moduleSchema = new Schema<IModule>(
  {
    courseId: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    order: { type: Number, required: true, min: 1 },
    lessons: { type: [lessonSchema], default: [] },
    quizId: { type: Schema.Types.ObjectId, ref: 'Quiz' },
  },
  { timestamps: true },
)

moduleSchema.index({ courseId: 1, order: 1 })

export const Module = model<IModule>('Module', moduleSchema)
export type ModuleDoc = HydratedDocument<IModule>

/** The module shape the frontend expects (matches src/types/lesson.ts). */
export function toPublicModule(
  mod: ModuleDoc,
  canAccessLesson: (lesson: ILesson) => boolean,
) {
  return {
    id: mod.id as string,
    courseId: mod.courseId.toString(),
    title: mod.title,
    order: mod.order,
    ...(mod.quizId && { quizId: mod.quizId.toString() }),
    lessons: mod.lessons.map((lesson) => {
      const allowed = canAccessLesson(lesson)
      const playbackUrl = lesson.video
        ? videoPlaybackUrl(lesson.video)
        : lesson.videoUrl
      return {
        id: lesson._id.toString(),
        title: lesson.title,
        durationMinutes: lesson.durationMinutes,
        isPreview: lesson.isPreview,
        description: lesson.description,
        hasVideo: Boolean(lesson.video || lesson.videoUrl),
        // Which slot provides the video, so the builder can tell an uploaded
        // file (whose playback link is signed and must never be saved back)
        // apart from a pasted external link it may edit.
        ...(lesson.video
          ? { videoSource: 'upload' as const }
          : lesson.videoUrl
            ? { videoSource: 'external' as const }
            : {}),
        // The pasted link itself, for the builder's edit field. Same access
        // gate as playback: only people who may watch the lesson see it.
        ...(allowed && lesson.videoUrl
          ? { externalVideoUrl: lesson.videoUrl }
          : {}),
        ...(lesson.video?.durationSeconds
          ? { videoDurationSeconds: lesson.video.durationSeconds }
          : {}),
        // Video links and downloads are only revealed to people who may use them.
        ...(allowed && playbackUrl ? { videoUrl: playbackUrl } : {}),
        resources: allowed
          ? lesson.resources.map((r) => ({ label: r.label, url: r.url }))
          : [],
      }
    }),
  }
}
