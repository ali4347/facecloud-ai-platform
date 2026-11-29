import { apiFetch } from './client'
import { currentPortal } from '../portal'
import { inPanel } from '../panel'
import type { Page } from './images'

export type NotificationSeverity = 'info' | 'success' | 'warning' | 'error'

export interface UserNotification {
  id: number
  event_type: string
  severity: NotificationSeverity
  title: string
  message: string
  /** A page of this app to open for it, for example /dashboard/downloads. */
  action_path: string
  is_read: boolean
  created_at: string
}

export function listNotifications(page = 1, signal?: AbortSignal, options: { unreadOnly?: boolean } = {}): Promise<Page<UserNotification>> {
  const unread = options.unreadOnly ? '&unread=true' : ''
  return apiFetch<Page<UserNotification>>(`/api/notifications/?page=${page}${unread}`, { signal })
}

export async function getUnreadCount(signal?: AbortSignal): Promise<number> {
  const data = await apiFetch<{ unread_count: number }>('/api/notifications/unread-count/', { signal })
  return data.unread_count
}

export function markNotificationRead(id: number): Promise<unknown> {
  return apiFetch(`/api/notifications/${id}/read/`, { method: 'POST' })
}

export function markAllNotificationsRead(): Promise<unknown> {
  return apiFetch('/api/notifications/mark-all-read/', { method: 'POST' })
}

export function deleteNotification(id: number): Promise<unknown> {
  return apiFetch(`/api/notifications/${id}/`, { method: 'DELETE' })
}

/** The per-event on/off switches on Settings → Notifications. */
export interface NotificationPreferences {
  photo_accepted: boolean
  photo_rejected: boolean
  batch_upload_finished: boolean
  person_group_created: boolean
  email_notifications: boolean
  live_session_alerts: boolean
  /** Moderators: updates about reviews assigned to them. Missing on a backend older than the moderator console work. */
  moderator_review_updates?: boolean
}

export function getNotificationPreferences(signal?: AbortSignal): Promise<NotificationPreferences> {
  return apiFetch<NotificationPreferences>('/api/notifications/preferences/', { signal })
}

export function updateNotificationPreferences(patch: Partial<NotificationPreferences>): Promise<NotificationPreferences> {
  return apiFetch<NotificationPreferences>('/api/notifications/preferences/', { method: 'PATCH', body: patch })
}

/** Pages the backend names that this app calls something else. Anything unknown gets no link rather than a dead one. */
const ROUTE_ALIASES: Record<string, string> = { '/dashboard/uploads': '/dashboard/jobs' }
const KNOWN_PREFIXES = [
  '/dashboard/images', '/dashboard/groups', '/dashboard/downloads', '/dashboard/jobs', '/dashboard/processing',
  '/dashboard/notifications', '/dashboard/activity', '/dashboard/settings', '/dashboard/upload', '/admin/inbox',
  // Download approval: the requester's page, and the reviewer's (which carries ?organization=<id>).
  '/dashboard/download-requests', '/moderator/download-requests',
  // Leave requests: the moderator's list, and the member's organization page (the backend's links for the five leave_request_* events).
  '/moderator/leave-requests', '/dashboard/organization',
]

export function resolveNotificationPath(path: string): string | null {
  if (!path) return null
  const aliased = ROUTE_ALIASES[path] ?? path
  const bare = aliased.split('?')[0]          // a link may carry a query (/admin/inbox?kind=contact&id=7)
  if (!KNOWN_PREFIXES.some(prefix => bare === prefix || bare.startsWith(prefix + '/'))) return null
  return forThisPortal(aliased)
}

/**
 * A reviewer's link ("/moderator/…") read in the user portal belongs to an organization owner, who reviews in the Owner
 * Panel: send it there instead of to the moderator sign-in page. In the moderator portal it stays as it is.
 */
export function forThisPortal(path: string): string {
  return currentPortal() === 'user' ? inPanel('/owner', path) : path
}

/** Tell the bell that something changed the unread count (the page and the bell are separate components). */
export const NOTIFICATIONS_CHANGED = 'fc:notifications'
export const announceNotificationsChanged = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED))
