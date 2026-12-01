import { Navigate, useLocation } from 'react-router-dom'
import type { Role } from '../../data/mock'
import { clearSession, readSessionRaw } from '../../lib/session'
import { loginStore, wasSignedInKey } from '../../lib/portal'

interface ProtectedRouteProps {
  children: React.ReactNode
  allowedRole: Role
}

export function ProtectedRoute({ children, allowedRole }: ProtectedRouteProps) {
  const location = useLocation()
  
  // This portal's own session: the user, admin and moderator sessions are stored apart, so signing in to one
  // portal never signs another out or sends it to "Access Denied".
  const sessionStr = readSessionRaw(allowedRole)
  
  if (!sessionStr) {
    // Redirect to corresponding login route with expired flag if there was a prior session
    // Only this portal's own "was signed in" mark counts, and only in this tab: a link opened in a new tab simply asks for the sign-in.
    // Cookies are not a sign of a session: a browser shares them between every port of localhost (another local app's cookie showed
    // "Your session has expired" to a person who had never signed in here).
    let hadSession = false
    try { hadSession = !!loginStore()?.getItem(wasSignedInKey(allowedRole)) } catch { /* blocked storage */ }
    const state = hadSession ? { sessionExpired: true } : undefined
    if (allowedRole === 'admin') {
      return <Navigate to="/admin/login" state={state ?? { from: location }} replace />
    }
    if (allowedRole === 'moderator') {
      return <Navigate to="/moderator/login" state={state ?? { from: location }} replace />
    }
    return <Navigate to="/login" state={state ?? { from: location }} replace />
  }

  try {
    const session = JSON.parse(sessionStr)

    if (session.role !== allowedRole) {
      return <Navigate to="/unauthorized" replace />
    }
    // Mark that user was logged in, so we can detect expiry on next redirect
    try { loginStore()?.setItem(wasSignedInKey(allowedRole), '1') } catch { /* blocked storage */ }
  } catch (e) {
    clearSession(allowedRole)
    return <Navigate to="/login" state={{ sessionExpired: true }} replace />
  }

  return <>{children}</>
}
