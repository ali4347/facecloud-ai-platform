import { useState, useEffect, useCallback, useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence } from 'framer-motion'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { FloatingNav } from './FloatingNav'
import { UploadDialog } from '../features/UploadDialog'
import { ErrorBoundary } from '../ui/ErrorBoundary'
import { NoOrganizationGuard } from '../moderator/NoOrganizationGuard'
import { DownloadAccessHost } from '../downloads/DownloadAccessHost'
import { ReviewPromptHost } from '../reviews/ReviewPromptHost'
import { useAppearance } from '../../lib/theme'
import type { Role } from '../../data/mock'
import { SESSION_LOST_EVENT, type SessionLostDetail } from '../../lib/api/client'
import { logout } from '../../lib/api/auth'
import { clearSession } from '../../lib/session'
import { forgetActivity, loginPathFor, type SessionEndReason } from '../../lib/sessionPolicy'
import { useIdleSignOut } from '../../lib/useIdleSignOut'

interface AppShellProps {
  role: Role
  /** The organization owner's panel (/owner) or an organization user's workspace (/workspace): the user portal's session with their own sidebar, and no personal upload. */
  panel?: 'owner' | 'member'
}

export function AppShell({ role, panel }: AppShellProps) {
  const personal = role === 'user' && !panel
  const [sidebarOpen, setSidebarOpen] = useState(false)
  // The "+" in the bottom bar opens the upload popup over the current page (a member's shell only).
  const [uploadOpen, setUploadOpen] = useState(false)
  const closeUpload = useCallback(() => setUploadOpen(false), [])
  const [appearance, toggleAppearance] = useAppearance()
  const navigate = useNavigate()
  const location = useLocation()

  /* Back to this portal's sign-in page, saying why the session ended. */
  const signedOut = useRef(false)
  const signOutBecause = useCallback((reason: SessionEndReason) => {
    // Once: the sign-out that follows an idle timeout must not replace "after 15 minutes of inactivity" with a vaguer reason.
    if (signedOut.current) return
    signedOut.current = true
    clearSession(role)
    forgetActivity(role)
    navigate(loginPathFor(role), { replace: true, state: { sessionExpired: true, reason } })
  }, [role, navigate])

  /* The API says the session is over (revoked, not used within its idle window, past its time limit, or the server no longer knows it). */
  useEffect(() => {
    const onLost = (event: Event) => signOutBecause((event as CustomEvent<SessionLostDetail>).detail?.reason ?? 'ended')
    window.addEventListener(SESSION_LOST_EVENT, onLost)
    return () => window.removeEventListener(SESSION_LOST_EVENT, onLost)
  }, [signOutBecause])

  /* No activity for the idle window (15 minutes for an administrator, 30 for everyone else): end the session on the server too. */
  useIdleSignOut(role, useCallback(() => {
    void logout()   // reads the refresh token at once, then revokes it; the page moves on without waiting
    signOutBecause('idle')
  }, [signOutBecause]))

  // Escape key listener to close sidebar
  useEffect(() => {
    if (!sidebarOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [sidebarOpen])

  // Body scroll lock on mobile
  useEffect(() => {
    if (sidebarOpen && window.innerWidth < 1024) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [sidebarOpen])

  return (
    <div className="fc-app min-h-screen relative">
      {/* The ground: a warm wash and three slow blobs behind everything */}
      <div className="fc-backdrop" aria-hidden="true">
        <span className="fc-shape fc-shape-left" />
        <span className="fc-shape fc-shape-right" />
        <span className="fc-shape fc-shape-shelf" />
        <span className="fc-shape fc-shape-floor" />
        <span className="fc-blob fc-blob-1" />
        <span className="fc-blob fc-blob-2" />
        <span className="fc-blob fc-blob-3" />
      </div>

      {/* Sidebar */}
      <Sidebar role={role} panel={panel} isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-[2px] lg:hidden cursor-default w-full h-full text-left"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main content */}
      <div className="flex flex-col min-h-screen relative z-10">
        <Topbar
          role={role}
          sidebarOpen={sidebarOpen}
          onMenuClick={() => setSidebarOpen(o => !o)}
          onCloseSidebar={() => setSidebarOpen(false)}
          appearance={appearance}
          onToggleAppearance={toggleAppearance}
        />
        <main className="flex-1 px-3 sm:px-5 lg:pl-[60px] lg:pr-6 pt-4 pb-28">
          {/* One glass sheet holds the page; the floating pill below needs the extra bottom room. */}
          <div className="fc-stage page-enter">
            <ErrorBoundary key={location.pathname}>
              {role === 'moderator' ? <NoOrganizationGuard><Outlet /></NoOrganizationGuard> : <Outlet />}
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <FloatingNav role={role} panel={panel} onUpload={personal ? () => setUploadOpen(true) : undefined} />

      {/* Inside .fc-app, not a portal to <body>: the glass styling is scoped to it. */}
      {personal && (
        <AnimatePresence>
          {uploadOpen && <UploadDialog key="upload-dialog" onClose={closeUpload} />}
        </AnimatePresence>
      )}
      {/* A download an approval-required organization refused, from any screen: explain it and offer to request access. */}
      {personal && <DownloadAccessHost />}
      {/* The one-time "How was FaceCloud?" card after a download: every user-portal session (personal, owner panel, member workspace), never moderators or admins. */}
      {role === 'user' && <ReviewPromptHost />}
    </div>
  )
}
