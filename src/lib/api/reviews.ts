import { apiFetch } from './client'

/** Whether to show the "How was FaceCloud?" card: true at most once per person, and only in the user portal. */
export interface ReviewPrompt {
  should_ask: boolean
  eligible: boolean
  status: 'not_asked' | 'submitted' | 'dismissed'
}

export interface OwnReview {
  id: number
  status: 'submitted' | 'dismissed'
  rating: number | null
  comment: string
  source: string
  created_at: string
}

/** A review as the administrators see it. */
export interface AdminReview {
  id: number
  rating: number
  comment: string
  source: string
  created_at: string
  user_id: number
  username: string
  email: string
  full_name: string
}

export interface ReviewSummary {
  count: number
  average: number | null
  /** Submitted reviews per star, keys "1" to "5". */
  distribution: Record<string, number>
  /** People who closed the card without reviewing. */
  dismissed: number
}

export interface AdminReviewList {
  count: number
  results: AdminReview[]
  summary: ReviewSummary
}

export const COMMENT_LIMIT = 2000

export const getReviewPrompt = (signal?: AbortSignal) => apiFetch<ReviewPrompt>('/api/reviews/prompt/', { signal })
export const submitReview = (rating: number, comment: string) =>
  apiFetch<OwnReview>('/api/reviews/', { method: 'POST', body: { rating, comment } })
export const dismissReview = () => apiFetch<OwnReview>('/api/reviews/dismiss/', { method: 'POST' })

export interface AdminReviewQuery { rating?: number; limit?: number; offset?: number }

export const listAdminReviews = (params: AdminReviewQuery = {}, signal?: AbortSignal) => {
  const query = new URLSearchParams()
  if (params.rating) query.set('rating', String(params.rating))
  if (params.limit) query.set('limit', String(params.limit))
  if (params.offset) query.set('offset', String(params.offset))
  const text = query.toString()
  return apiFetch<AdminReviewList>(`/api/reviews/admin/${text ? `?${text}` : ''}`, { signal })
}
