import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { USE_API } from './api/config'
import {
  getOrganization, listOrgInvitations, listOrgMembers, type MyOrganization, type OrganizationDetail, type OrgInvitation, type OrgMembership,
} from './api/organizations'
import { chooseModeratorOrganization } from './moderationData'
import { useOwnedOrganizations } from './useOwnedOrganizations'
import { messageFor } from './useApiResource'
import { planAwareMessage } from './seats'

/**
 * The Organization Owner Panel (/owner): the owner's own console, separate from their personal workspace, in the same way the
 * administrator and the moderator have theirs. The owner signs in on the ordinary sign-in page (the user portal's session),
 * so this panel needs no account of its own. The organization, its people and its waiting invitations are loaded once here
 * and shared by every page of the panel.
 */

/** What a role is called on the owner's screens: a "member" is simply a user of the organization. */
export const ROLE_LABEL: Record<string, string> = { owner: 'Owner', moderator: 'Moderator', member: 'User' }

const CHOICE_KEY = 'fc_owner_organization'

export interface OwnerPanelState {
  owned: MyOrganization[]
  org: MyOrganization
  id: number
  detail: OrganizationDetail | null
  members: OrgMembership[]
  invites: OrgInvitation[]
  loading: boolean
  error: string | null
  suspended: boolean
  busy: string | null
  toast: { text: string; bad?: boolean } | null
  chooseOrganization: (id: number) => void
  reload: () => Promise<void>
  say: (text: string, bad?: boolean) => void
  /** Run one change, report it, reload the organization. Returns whether it worked. */
  act: (key: string, work: () => Promise<unknown>, done: string | ((result: unknown) => { text: string; bad: boolean })) => Promise<boolean>
  /** Active moderators, and moderator invitations still waiting (both hold the organization's moderator place). */
  moderators: OrgMembership[]
  moderatorInvites: OrgInvitation[]
  /** The plan's moderator limit (one per organization), or null when the server sets none. */
  moderatorLimit: number | null
  /** True when no further moderator may be appointed: the place is taken, or waits for an invitation. */
  moderatorTaken: boolean
  /** More moderators than the plan allows (an organization made before the one-moderator rule): the owner must choose one. */
  tooManyModerators: boolean
}

const OwnerPanelContext = createContext<OwnerPanelState | null>(null)

export function useOwnerPanel(): OwnerPanelState {
  const state = useContext(OwnerPanelContext)
  if (!state) throw new Error('useOwnerPanel is used outside the Owner Panel')
  return state
}

function rememberedChoice(): number | null {
  try { const raw = sessionStorage.getItem(CHOICE_KEY); return raw ? Number(raw) : null } catch { return null }
}

/** Only owners enter the panel; anyone else goes back to their own dashboard. */
export function OwnerAccessGate({ children }: { children: ReactNode }) {
  const { owned, loading } = useOwnedOrganizations()
  if (!USE_API) return <Navigate to="/dashboard" replace />
  if (loading) return <div className="min-h-screen flex items-center justify-center text-ink-faint"><Loader2 className="w-6 h-6 animate-spin" /></div>
  if (owned.length === 0) return <Navigate to="/dashboard" replace />
  return <OwnerPanelProvider owned={owned}>{children}</OwnerPanelProvider>
}

function OwnerPanelProvider({ owned, children }: { owned: MyOrganization[]; children: ReactNode }) {
  const [orgId, setOrgId] = useState<number | null>(rememberedChoice)
  const org = owned.find(o => o.id === orgId) ?? owned[0]
  const id = org.id
  const suspended = org.status === 'suspended'
  const [detail, setDetail] = useState<OrganizationDetail | null>(null)
  const [members, setMembers] = useState<OrgMembership[]>([])
  const [invites, setInvites] = useState<OrgInvitation[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null)

  // The review, upload, download and leave pages of the panel work on "the organization chosen in the panel": point them at this one.
  useEffect(() => { chooseModeratorOrganization(id) }, [id])

  const say = useCallback((text: string, bad = false) => { setToast({ text, bad }); setTimeout(() => setToast(null), 4500) }, [])

  const reload = useCallback(async () => {
    if (suspended) return            // a suspended organization refuses every request; the pages say why instead
    setLoading(true); setError(null)
    try {
      const [m, i, d] = await Promise.all([listOrgMembers(id), listOrgInvitations(id), getOrganization(id)])
      setMembers(m); setInvites(i.filter(x => x.status === 'pending')); setDetail(d)
    } catch (caught) { setError(messageFor(caught)) } finally { setLoading(false) }
  }, [id, suspended])
  useEffect(() => { setDetail(null); setMembers([]); setInvites([]); void reload() }, [reload])

  const act = useCallback<OwnerPanelState['act']>(async (key, work, done) => {
    setBusy(key)
    try {
      const result = await work()
      if (typeof done === 'function') { const o = done(result); say(o.text, o.bad) } else say(done)
      await reload()
      return true
    } catch (caught) { say(planAwareMessage(caught, messageFor), true); return false } finally { setBusy(null) }
  }, [reload, say])

  const chooseOrganization = useCallback((next: number) => {
    setOrgId(next)
    try { sessionStorage.setItem(CHOICE_KEY, String(next)) } catch { /* the choice just will not be remembered */ }
  }, [])

  const value = useMemo<OwnerPanelState>(() => {
    const moderators = members.filter(m => m.role === 'moderator' && m.status === 'active')
    const moderatorInvites = invites.filter(i => i.role === 'moderator')
    const limit = detail?.limits?.moderators
    const moderatorLimit = limit === undefined ? null : limit
    const held = moderators.length + moderatorInvites.length
    return {
      owned, org, id, detail, members, invites, loading, error, suspended, busy, toast, chooseOrganization, reload, say, act,
      moderators, moderatorInvites, moderatorLimit,
      moderatorTaken: moderatorLimit !== null && held >= moderatorLimit,
      tooManyModerators: moderatorLimit !== null && moderators.length > moderatorLimit,
    }
  }, [owned, org, id, detail, members, invites, loading, error, suspended, busy, toast, chooseOrganization, reload, say, act])

  return <OwnerPanelContext.Provider value={value}>{children}</OwnerPanelContext.Provider>
}
