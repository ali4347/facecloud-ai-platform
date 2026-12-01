import { activityKey, currentPortal, idleWindowKey, loginStore, type Portal } from './portal'

/**
 * How long a session may sit unused, per portal, and when it was last used — in this tab.
 *
 * The server ends a session that is not used for its idle window (30 minutes, 15 for an administrator) and any session
 * after its absolute limit (24 hours, 8 for an administrator). This side counts the person's own activity — mouse,
 * keyboard, touch, scroll, focus — so a session ends on time even when the page sends no request, and says why.
 */

/** The login response's `session` object (backend accounts/sessions.session_limits). */
export interface SessionLimits {
  idle_timeout_seconds?: number
  max_age_seconds?: number
}

/** The backend's defaults (SESSION_IDLE_MINUTES_ADMIN / SESSION_IDLE_MINUTES), used until a login says otherwise. */
export const DEFAULT_IDLE_SECONDS: Record<Portal, number> = { admin: 15 * 60, moderator: 30 * 60, user: 30 * 60 }

/** Why a session ended, as the sign-in page explains it. */
export type SessionEndReason = 'idle' | 'expired' | 'ended'

function read(key: string): string | null {
  try { return loginStore()?.getItem(key) ?? null } catch { return null }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) loginStore()?.removeItem(key)
    else loginStore()?.setItem(key, value)
  } catch {
    // Blocked storage: the window falls back to the default and activity is counted from page load.
  }
}

/** Keep the limits a sign-in reported, and count the sign-in itself as activity. */
export function rememberSessionLimits(limits: SessionLimits | undefined, portal: Portal = currentPortal()): void {
  const seconds = Number(limits?.idle_timeout_seconds)
  write(idleWindowKey(portal), Number.isFinite(seconds) && seconds > 0 ? String(Math.round(seconds)) : null)
  noteActivity(portal)
}

/** The idle window of this portal's session, in milliseconds. */
export function idleWindowMs(portal: Portal = currentPortal()): number {
  const stored = Number(read(idleWindowKey(portal)))
  return (Number.isFinite(stored) && stored > 0 ? stored : DEFAULT_IDLE_SECONDS[portal]) * 1000
}

export function lastActivity(portal: Portal = currentPortal()): number | null {
  const stored = Number(read(activityKey(portal)))
  return Number.isFinite(stored) && stored > 0 ? stored : null
}

export function noteActivity(portal: Portal = currentPortal(), at: number = Date.now()): void {
  write(activityKey(portal), String(at))
}

/** True when this portal's session has gone unused for its whole idle window. */
export function isIdle(portal: Portal = currentPortal(), now: number = Date.now()): boolean {
  const last = lastActivity(portal)
  return last !== null && now - last >= idleWindowMs(portal)
}

/** Forget the activity record when the session ends (the idle window is kept for the next sign-in's message). */
export function forgetActivity(portal: Portal = currentPortal()): void {
  write(activityKey(portal), null)
}

/** The sentence the sign-in page shows after a session ended. */
export function sessionEndMessage(reason: SessionEndReason | undefined, portal: Portal = currentPortal()): string {
  if (reason === 'idle') {
    const minutes = Math.round(idleWindowMs(portal) / 60000)
    return `You were signed out after ${minutes} minutes of inactivity. Please sign in again.`
  }
  if (reason === 'expired') return 'Your session reached its time limit. Please sign in again.'
  return 'Your session has expired. Please sign in again.'
}

/** The sign-in page of a portal. */
export function loginPathFor(portal: Portal): string {
  return portal === 'admin' ? '/admin/login' : portal === 'moderator' ? '/moderator/login' : '/login'
}
