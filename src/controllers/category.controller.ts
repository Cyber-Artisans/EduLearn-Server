import type { RequestHandler } from 'express'
import { Category } from '../models/Category'
import { Course } from '../models/Course'

export const listCategories: RequestHandler = async (_req, res) => {
  const [categories, counts] = await Promise.all([
    Category.find().sort({ order: 1 }),
    Course.aggregate<{ _id: string; count: number }>([
      { $match: { status: 'published' } },
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
    ]),
  ])

  const countById = new Map(counts.map((c) => [c._id, c.count]))

  res.json({
    success: true,
    data: {
      categories: categories.map((c) => ({
        id: c._id,
        name: c.name,
        icon: c.icon,
        color: c.color,
        courseCount: countById.get(c._id) ?? 0,
      })),
    },
  })
}
