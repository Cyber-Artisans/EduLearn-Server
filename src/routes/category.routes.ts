import { Router } from 'express'
import { listCategories } from '../controllers/category.controller'

export const categoryRouter = Router()

categoryRouter.get('/', listCategories)
