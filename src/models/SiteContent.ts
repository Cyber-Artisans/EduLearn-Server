import { Schema, model, type HydratedDocument } from 'mongoose'

export const SITE_CONTENT_KEYS = ['team', 'faqs'] as const
export type SiteContentKey = (typeof SITE_CONTENT_KEYS)[number]

export interface TeamMemberItem {
  id: string
  name: string
  role: string
  avatar: string
  bio: string
  socials?: { label: string; url: string }[]
}

export interface FaqItem {
  id: string
  question: string
  answer: string
}

export interface ISiteContent {
  key: SiteContentKey
  /** Ordered display items; shape depends on `key` (TeamMemberItem[] or FaqItem[]). */
  items: Record<string, unknown>[]
  createdAt: Date
  updatedAt: Date
}

const siteContentSchema = new Schema<ISiteContent>(
  {
    key: { type: String, enum: SITE_CONTENT_KEYS, required: true, unique: true },
    items: { type: Schema.Types.Mixed, default: [] },
  },
  { timestamps: true },
)

export const SiteContent = model<ISiteContent>('SiteContent', siteContentSchema)
export type SiteContentDoc = HydratedDocument<ISiteContent>
