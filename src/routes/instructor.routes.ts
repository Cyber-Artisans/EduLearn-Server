import { Router } from 'express'
import { getInstructor, listInstructors } from '../controllers/instructor.controller'

export const instructorRouter = Router()

instructorRouter.get('/', listInstructors)
instructorRouter.get('/:id', getInstructor)
