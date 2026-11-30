import type { Role } from '../data/mock'

/**
 * The three doors into the app: the user dashboard, the admin console and the moderator panel.
 *
 * Each portal keeps its session under its own keys, so they can be signed in side by side and each one signs out on
 * its own. The keys live in this tab's sessionStorage (see loginStore): every tab is signed in, or not, on its own.
 */
export type Portal = Role

/** Which portal a path belongs to. Public pages, the user login and the user dashboard are all "user". */
export function portalForPath(path: string): Portal {
  if (path === '/admin' || path.startsWith('/admin/')) return 'admin'
  if (path === '/moderator' || path.startsWith('/moderator/')) return 'moderator'
  return 'user'
}

/** The portal of the page the person is on right now. */
export function currentPortal(): Portal {
  return portalForPath(window.location.pathname)
}

export const sessionKey = (portal: Portal) => `facecloud_session:${portal}`
export const refreshKey = (portal: Portal) => `facecloud_refresh:${portal}`
export const wasSignedInKey = (portal: Portal) => `fc_was_logged_in:${portal}`

export const idleWindowKey = (portal: Portal) => `facecloud_idle:${portal}`
export const activityKey = (portal: Portal) => `facecloud_activity:${portal}`

/**
 * Where a signed-in session lives: this tab only.
 *
 * sessionStorage belongs to one tab, survives a reload of that tab and is gone when the tab closes. So a link copied
 * into a new tab (or a new window) opens signed out and asks for the sign-in again, while reloading the same tab keeps
 * the person signed in. The portals keep their own keys inside it, as before.
 */
export function loginStore(): Storage | null {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

const LEGACY_SESSION = 'facecloud_session'
const LEGACY_REFRESH = 'facecloud_refresh'
const LEGACY_FLAG = 'fc_was_logged_in'
const PORTALS: Portal[] = ['user', 'admin', 'moderator']

/**
 * Sessions used to be kept in localStorage, shared by every tab and lasting until the refresh token died (it used to
 * live 7 days and renew itself). Those copies are removed, not moved: everyone signs in once more, into a session that
 * belongs to one tab and ends when it is not used.
 */
function forgetSharedSessions(): void {
  try {
    for (const key of [LEGACY_SESSION, LEGACY_REFRESH, LEGACY_FLAG]) localStorage.removeItem(key)
    for (const portal of PORTALS) {
      localStorage.removeItem(sessionKey(portal))
      localStorage.removeItem(refreshKey(portal))
      localStorage.removeItem(wasSignedInKey(portal))
    }
  } catch {
    // Blocked storage: there is nothing stored to forget.
  }
}

forgetSharedSessions()
