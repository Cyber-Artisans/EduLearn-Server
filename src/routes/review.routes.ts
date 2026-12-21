import { Router } from 'express'
import { listFeaturedReviews } from '../controllers/review.controller'

export const reviewRouter = Router()

reviewRouter.get('/featured', listFeaturedReviews)
