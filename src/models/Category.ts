import { Schema, model } from 'mongoose'

export const CATEGORY_COLORS = [
  'primary',
  'secondary',
  'accent',
  'info',
  'success',
  'warning',
  'error',
  'neutral',
] as const
export type CategoryColor = (typeof CATEGORY_COLORS)[number]

export interface ICategory {
  /** Readable id such as "web-dev" - the same ids the frontend already uses. */
  _id: string
  name: string
  icon: string
  color: CategoryColor
  order: number
}

const categorySchema = new Schema<ICategory>({
  _id: { type: String, required: true },
  name: { type: String, required: true, trim: true },
  icon: { type: String, required: true },
  color: { type: String, enum: CATEGORY_COLORS, default: 'primary' },
  order: { type: Number, default: 0 },
})

export const Category = model<ICategory>('Category', categorySchema)
