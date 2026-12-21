import type { Types } from 'mongoose'
import { Course } from '../models/Course'
import { Instructor, type InstructorStats } from '../models/Instructor'
import { defaultAvatar, type UserDoc } from '../models/User'

/** Makes sure an instructor account has a public Instructor profile, and returns its id. */
export async function ensureInstructorProfile(user: UserDoc): Promise<Types.ObjectId> {
  if (user.instructorId && (await Instructor.exists({ _id: user.instructorId }))) {
    return user.instructorId
  }

  const profile =
    (await Instructor.findOne({ userId: user._id })) ??
    (await Instructor.create({
      userId: user._id,
      name: user.name,
      avatar: user.avatar || defaultAvatar(user.email),
      headline: 'Instructor',
      bio: user.bio,
    }))

  user.instructorId = profile._id
  await user.save()
  return profile._id
}

/** Copies a changed account profile (name, bio, avatar) onto the public instructor profile. */
export async function syncInstructorProfile(user: UserDoc): Promise<void> {
  if (!user.instructorId) return
  await Instructor.updateOne(
    { _id: user.instructorId },
    { name: user.name, bio: user.bio, avatar: user.avatar || defaultAvatar(user.email) },
  )
  await Course.updateMany(
    { instructorId: user.instructorId },
    { instructorName: user.name },
  )
}

/** Live course count, student count and average rating per instructor (published courses only). */
export async function loadInstructorStats(): Promise<Map<string, InstructorStats>> {
  const rows = await Course.aggregate<{
    _id: Types.ObjectId
    courseCount: number
    studentCount: number
    weightedRating: number
    ratingCount: number
  }>([
    { $match: { status: 'published' } },
    {
      $group: {
        _id: '$instructorId',
        courseCount: { $sum: 1 },
        studentCount: { $sum: '$students' },
        weightedRating: { $sum: { $multiply: ['$rating', '$ratingCount'] } },
        ratingCount: { $sum: '$ratingCount' },
      },
    },
  ])

  return new Map(
    rows.map((row) => [
      row._id.toString(),
      {
        courseCount: row.courseCount,
        studentCount: row.studentCount,
        rating:
          row.ratingCount > 0
            ? Math.round((row.weightedRating / row.ratingCount) * 10) / 10
            : 0,
        ratingCount: row.ratingCount,
      },
    ]),
  )
}
