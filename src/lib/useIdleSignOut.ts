import { useEffect, useRef } from 'react'
import { keepSessionAlive } from './api/client'
import type { Portal } from './portal'
import { idleWindowMs, isIdle, lastActivity, noteActivity } from './sessionPolicy'

/** What counts as the person being there. */
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel', 'scroll'] as const
/** Activity is written down at most this often (mousemove fires constantly). */
const NOTE_EVERY_MS = 5_000
/** How often an untouched page checks whether its idle window has passed. */
const CHECK_EVERY_MS = 15_000

/**
 * Sign the portal out after its idle window without any activity: 15 minutes for an administrator, 30 for everyone else
 * (or what the sign-in reported). Activity is mouse, keyboard, touch, scroll and coming back to the tab. Coming back after
 * the window has passed (a laptop that slept, a tab left in the background) signs out at once rather than counting as
 * activity. While the person is active the refresh token is renewed ahead of time, so the server's own idle limit, which
 * only sees requests, never ends a session that is in use.
 */
export function useIdleSignOut(portal: Portal, onIdle: () => void): void {
  const onIdleRef = useRef(onIdle)
  useEffect(() => { onIdleRef.current = onIdle }, [onIdle])

  useEffect(() => {
    if (lastActivity(portal) === null) noteActivity(portal)
    let ended = false
    let lastNoted = 0

    const end = () => {
      if (ended) return
      ended = true
      onIdleRef.current()
    }
    const onActivity = () => {
      if (ended) return
      if (isIdle(portal)) { end(); return }
      const now = Date.now()
      if (now - lastNoted < NOTE_EVERY_MS) return
      lastNoted = now
      noteActivity(portal, now)
      void keepSessionAlive(idleWindowMs(portal))
    }
    const onVisibility = () => { if (document.visibilityState === 'visible') onActivity() }
    const check = () => { if (!ended && isIdle(portal)) end() }

    for (const name of ACTIVITY_EVENTS) window.addEventListener(name, onActivity, { passive: true, capture: true })
    window.addEventListener('focus', onActivity)
    document.addEventListener('visibilitychange', onVisibility)
    const timer = window.setInterval(check, CHECK_EVERY_MS)
    return () => {
      for (const name of ACTIVITY_EVENTS) window.removeEventListener(name, onActivity, { capture: true })
      window.removeEventListener('focus', onActivity)
      document.removeEventListener('visibilitychange', onVisibility)
      window.clearInterval(timer)
    }
  }, [portal])
}
