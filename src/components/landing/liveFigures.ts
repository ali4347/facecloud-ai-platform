import type { PublicStats } from '../../lib/api/publicStats'

export interface Figure { key: string; end: number; label: string; prefix?: string; suffix?: string; decimals: number; grouping?: boolean }

/** The cards to show, in order, from whatever the server could count. A figure the server has no value for is left out. */
export function figuresFrom(stats: PublicStats): Figure[] {
  const out: Figure[] = [
    { key: 'images', end: stats.images_processed, label: 'Photos processed', decimals: 0, grouping: true },
    { key: 'faces', end: stats.faces_detected, label: 'Faces detected', decimals: 0, grouping: true },
  ]
  if (stats.face_detection_rate !== null) out.push({ key: 'rate', end: Math.round(stats.face_detection_rate * 1000) / 10, suffix: '%', label: 'Photos with a face found', decimals: 1 })
  if (stats.avg_processing_seconds !== null) out.push({ key: 'time', end: stats.avg_processing_seconds, suffix: 's', label: 'Avg. processing time', decimals: stats.avg_processing_seconds < 10 ? 1 : 0 })
  if (out.length < 4) out.push({ key: 'folders', end: stats.person_folders, label: 'Person folders created', decimals: 0, grouping: true })
  return out.slice(0, 4)
}
