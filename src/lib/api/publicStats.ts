import { apiFetch } from './client'
import { USE_API } from './config'

/**
 * Platform figures for the public landing page, counted by the backend from its own database
 * (`GET /api/public/stats/`, backend PR #190: no sign-in, cached 600 s on the server). Aggregates only.
 */
export interface PublicStats {
  images_processed: number
  faces_detected: number
  /** Share of processed photos in which at least one face was found, 0..1; null before anything was processed. */
  face_detection_rate: number | null
  /** Mean processing time of a photo, in seconds, over the last `average_window_days`; null when nothing ran in that window. */
  avg_processing_seconds: number | null
  average_window_days: number | null
  person_folders: number
  generated_at: string
}

const count = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0
const maybe = (v: unknown): number | null => (count(v) ? v : null)

/** Accepts only the documented shape; anything else is treated as "no figures" rather than shown half-right. */
export function readPublicStats(raw: unknown): PublicStats | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (!count(r.images_processed) || !count(r.faces_detected)) return null
  const rate = maybe(r.face_detection_rate)
  return {
    images_processed: r.images_processed,
    faces_detected: r.faces_detected,
    face_detection_rate: rate !== null && rate <= 1 ? rate : null,
    avg_processing_seconds: maybe(r.avg_processing_seconds),
    average_window_days: maybe(r.average_window_days),
    person_folders: count(r.person_folders) ? r.person_folders : 0,
    generated_at: typeof r.generated_at === 'string' ? r.generated_at : '',
  }
}

/** The live figures, or null when the API is off (demo build), unreachable, or answers something unexpected. */
export async function getPublicStats(signal?: AbortSignal): Promise<PublicStats | null> {
  if (!USE_API) return null
  try {
    return readPublicStats(await apiFetch<unknown>('/api/public/stats/', { anonymous: true, signal }))
  } catch {
    return null
  }
}
