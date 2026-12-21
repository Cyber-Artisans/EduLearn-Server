import { Router } from 'express'
import { updateMe } from '../controllers/users.controller'
import {
  addToWishlist,
  getWishlist,
  removeFromWishlist,
  syncWishlist,
} from '../controllers/wishlist.controller'
import { authenticate } from '../middleware/auth'

export const usersRouter = Router()

usersRouter.patch('/me', authenticate, updateMe)
usersRouter.get('/me/wishlist', authenticate, getWishlist)
usersRouter.put('/me/wishlist/:courseId', authenticate, addToWishlist)
usersRouter.delete('/me/wishlist/:courseId', authenticate, removeFromWishlist)
usersRouter.post('/me/wishlist/sync', authenticate, syncWishlist)
