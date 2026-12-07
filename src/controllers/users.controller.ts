import type { RequestHandler } from 'express'
import { currentUser } from '../middleware/auth'
import { defaultAvatar, toPublicUser } from '../models/User'
<<<<<<< HEAD
<<<<<<< HEAD
=======
import { syncInstructorProfile } from '../services/instructorProfile'
>>>>>>> origin/Branch-Rafew
=======
import { syncInstructorProfile } from '../services/instructorProfile'
>>>>>>> origin/Branch-Irfan
import { updateProfileSchema } from '../validators/auth.validators'

export const updateMe: RequestHandler = async (req, res) => {
  const patch = updateProfileSchema.parse(req.body)
  const user = currentUser(req)

  // Only these three fields can be changed here; role and email are never editable.
  if (patch.name !== undefined) user.name = patch.name
  if (patch.bio !== undefined) user.bio = patch.bio
  if (patch.avatar !== undefined) user.avatar = patch.avatar || defaultAvatar(user.email)

  await user.save()
<<<<<<< HEAD
<<<<<<< HEAD
=======
  await syncInstructorProfile(user)
>>>>>>> origin/Branch-Rafew
=======
  await syncInstructorProfile(user)
>>>>>>> origin/Branch-Irfan
  res.json({ success: true, data: { user: toPublicUser(user) } })
}
