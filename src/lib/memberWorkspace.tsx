import { createContext, useContext, type ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { USE_API } from './api/config'
import type { MyOrganization } from './api/organizations'
import { useMemberOrganizations } from './useMemberOrganizations'
import { useOwnedOrganizations } from './useOwnedOrganizations'

/**
 * The Organization Workspace (/workspace): where a user of an organization works. It is not the simple user's dashboard:
 * photos are uploaded into the organization, its moderator reviews them, and nothing is downloaded directly (a download is a
 * request the moderator decides). A simple user (no organization) never sees any of this; an owner has the Owner Panel.
 */

const MemberContext = createContext<MyOrganization | null>(null)

/** The organization this person works in. */
export function useMemberOrganization(): MyOrganization {
  const org = useContext(MemberContext)
  if (!org) throw new Error('useMemberOrganization is used outside the Organization Workspace')
  return org
}

const spinner = <div className="min-h-screen flex items-center justify-center text-ink-faint"><Loader2 className="w-6 h-6 animate-spin" /></div>

/** Only a user of an organization enters; an owner goes to the Owner Panel, a simple user to their dashboard. */
export function MemberAccessGate({ children }: { children: ReactNode }) {
  const { organizations, loading } = useMemberOrganizations()
  const { owned, loading: loadingOwned } = useOwnedOrganizations()
  if (!USE_API) return <Navigate to="/dashboard" replace />
  if (loading || loadingOwned) return spinner
  if (owned.length > 0) return <Navigate to="/owner" replace />
  if (organizations.length === 0) return <Navigate to="/dashboard" replace />
  return <MemberContext.Provider value={organizations[0]}>{children}</MemberContext.Provider>
}

/** Where a /dashboard page lives in the Organization Workspace (the closest page when it has no counterpart). */
export function workspacePathFor(pathname: string, search = ''): string {
  const rules: [string, string][] = [
    ['/dashboard/download-requests', '/workspace/download-requests'],
    ['/dashboard/images', '/workspace/photos'],
    ['/dashboard/upload', '/workspace/upload'],
    ['/dashboard/notifications', '/workspace/notifications'],
    ['/dashboard/organization', '/workspace/organization'],
    ['/dashboard/settings', '/workspace/settings'],
  ]
  for (const [from, to] of rules) {
    if (pathname === from || pathname.startsWith(from + '/')) return to + pathname.slice(from.length) + search
  }
  return '/workspace'
}

/**
 * A user of an organization works in the Organization Workspace, never in the simple user's dashboard: any /dashboard page
 * (a bookmark, a notification link, a link inside a shared page) takes them to its workspace counterpart. Everyone else
 * (a simple user, an owner in their personal workspace) is let through untouched.
 */
export function MemberDashboardRedirect({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation()
  const { organizations, loading } = useMemberOrganizations()
  const { owned, loading: loadingOwned } = useOwnedOrganizations()
  if (!USE_API) return <>{children}</>
  if (loading || loadingOwned) return spinner
  if (organizations.length > 0 && owned.length === 0) return <Navigate to={workspacePathFor(pathname, search)} replace />
  return <>{children}</>
}
