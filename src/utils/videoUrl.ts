/**
 * Lesson video links an instructor may paste instead of uploading a file:
 * a YouTube or Vimeo page, or a direct https link to an MP4/WebM file.
 * Anything else (http, javascript:, arbitrary embed pages) is rejected so a
 * saved link can only ever become a known player embed or a <video> source.
 */
export const LESSON_VIDEO_URL_MESSAGE =
  'Video URL must be an https YouTube or Vimeo link, or a direct https link to an MP4/WebM file.'

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
])

const VIDEO_ID = /^[A-Za-z0-9_-]{6,20}$/

function isYouTubeUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase()
  if (!YOUTUBE_HOSTS.has(host)) return false
  if (host === 'youtu.be') {
    return VIDEO_ID.test(url.pathname.split('/').filter(Boolean)[0] ?? '')
  }
  if (url.pathname === '/watch') {
    return VIDEO_ID.test(url.searchParams.get('v') ?? '')
  }
  const [kind, id] = url.pathname.split('/').filter(Boolean)
  return (
    (kind === 'embed' || kind === 'shorts' || kind === 'live' || kind === 'v') &&
    VIDEO_ID.test(id ?? '')
  )
}

function isVimeoUrl(url: URL): boolean {
  const host = url.hostname.toLowerCase()
  if (host === 'vimeo.com' || host === 'www.vimeo.com') {
    // vimeo.com/<id> or vimeo.com/<id>/<hash> for unlisted videos.
    return /^\d+$/.test(url.pathname.split('/').filter(Boolean)[0] ?? '')
  }
  if (host === 'player.vimeo.com') {
    const [kind, id] = url.pathname.split('/').filter(Boolean)
    return kind === 'video' && /^\d+$/.test(id ?? '')
  }
  return false
}

export function isValidLessonVideoUrl(value: string): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol !== 'https:') return false
  if (isYouTubeUrl(url) || isVimeoUrl(url)) return true
  return /\.(mp4|webm)$/i.test(url.pathname)
}
