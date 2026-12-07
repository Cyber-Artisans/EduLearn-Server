const OBJECT_ID_RE = /^[a-f\d]{24}$/i

/** True only for a real 24-character MongoDB id (stricter than mongoose.isValidObjectId). */
export function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && OBJECT_ID_RE.test(value)
}
