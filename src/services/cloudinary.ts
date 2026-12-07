import { v2 as cloudinary } from 'cloudinary'
import { env } from '../config/env'
import { ApiError } from '../utils/ApiError'

const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env

const configured = Boolean(
  CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET,
)

if (configured) {
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  })
}

/** Formats browsers can play natively. Anything else is rejected by Cloudinary. */
const ALLOWED_FORMATS = 'mp4,webm'

export function isVideoConfigured(): boolean {
  return configured
}

function requireConfigured(): void {
  if (!configured) {
    throw new ApiError(
      503,
      'Video uploads are not set up on this server yet. Add the Cloudinary keys to the server settings.',
    )
  }
}

/** Every lesson has exactly one video slot, so a new upload replaces the old video. */
export function lessonVideoPublicId(lessonId: string): string {
  return `edulearn/lessons/${lessonId}`
}

export interface UploadSignature {
  uploadUrl: string
  /** Send every field, unchanged, with the file in one multipart POST to `uploadUrl`. */
  fields: Record<string, string>
}

/**
 * Lets the browser upload ONE lesson's video straight to Cloudinary. The signature only
 * works for these exact settings (private asset, this lesson's id, mp4/webm only) and
 * expires after an hour. The API secret never leaves the server.
 */
export function createVideoUploadSignature(lessonId: string): UploadSignature {
  requireConfigured()

  const params: Record<string, string> = {
    allowed_formats: ALLOWED_FORMATS,
    invalidate: 'true',
    overwrite: 'true',
    public_id: lessonVideoPublicId(lessonId),
    timestamp: String(Math.round(Date.now() / 1000)),
    type: 'authenticated',
  }
  const signature = cloudinary.utils.api_sign_request(
    params,
    CLOUDINARY_API_SECRET as string,
  )

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/video/upload`,
    fields: { ...params, api_key: CLOUDINARY_API_KEY as string, signature },
  }
}

export interface UploadedVideo {
  publicId: string
  version: number
  format: string
  bytes: number
  durationSeconds?: number
}

function httpCodeOf(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined
  const direct = (err as { http_code?: unknown }).http_code
  if (typeof direct === 'number') return direct
  const nested = (err as { error?: { http_code?: unknown } }).error?.http_code
  return typeof nested === 'number' ? nested : undefined
}

/**
 * Asks Cloudinary what was really uploaded for this lesson. The browser's word is never
 * trusted: this confirms the file exists, is a video, and is private.
 */
export async function fetchUploadedVideo(lessonId: string): Promise<UploadedVideo> {
  requireConfigured()

  try {
    const res = await cloudinary.api.resource(lessonVideoPublicId(lessonId), {
      resource_type: 'video',
      type: 'authenticated',
      media_metadata: true,
    })
    return {
      publicId: String(res.public_id),
      version: Number(res.version),
      format: String(res.format),
      bytes: Number(res.bytes) || 0,
      ...(typeof res.duration === 'number' && res.duration > 0
        ? { durationSeconds: res.duration }
        : {}),
    }
  } catch (err) {
    const code = httpCodeOf(err)
    if (code === 404) {
      throw new ApiError(
        400,
        'We could not find the uploaded video. Please try uploading it again.',
      )
    }
    if (code === 420 || code === 429) {
      throw new ApiError(503, 'The video service is busy. Please try again in a few minutes.')
    }
    console.error('Cloudinary lookup failed:', err)
    throw new ApiError(502, 'Could not check the upload with the video service. Please try again.')
  }
}

/**
 * A signed link to the private video. Anyone holding the link can watch it - on the free
 * Cloudinary plan these links cannot expire - so only hand it to people who may watch.
 */
export function videoPlaybackUrl(video: {
  publicId: string
  version: number
  format: string
}): string | undefined {
  if (!configured) return undefined
  return cloudinary.url(video.publicId, {
    resource_type: 'video',
    type: 'authenticated',
    sign_url: true,
    secure: true,
    version: video.version,
    format: video.format,
  })
}

/** Deletes a video from Cloudinary so it stops using storage. Never throws. */
export async function deleteVideoAsset(publicId: string): Promise<void> {
  if (!configured) return
  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: 'video',
      type: 'authenticated',
      invalidate: true,
    })
  } catch (err) {
    console.error(`Could not delete video ${publicId} from Cloudinary:`, err)
  }
}
