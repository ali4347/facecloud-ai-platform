import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Building2 } from 'lucide-react'
import { getOrganization } from '../../lib/api/organizations'
import { seatSummary, userSeats } from '../../lib/seats'
import type { PlanLimits, PlanUsage } from '../../lib/api/organizations'

export interface SectionLink {
  key: string
  label: string
  /** A route inside the portal, or a `#anchor` on the current page (the owner's one long page). */
  to: string
}

/**
 * The sections of the Organization Management Panel, per role, each pointing at a page or card that already exists.
 * A section a role cannot open is not listed (no dead links); the table of what exists is in docs/ORGANIZATION_PANEL.md.
 */
export const OWNER_SECTIONS: SectionLink[] = [
  { key: 'overview', label: 'Overview', to: '#org-overview' },
  { key: 'users', label: 'Users & Moderators', to: '#org-people' },
  { key: 'capacity', label: 'Subscription & Seats', to: '#org-capacity' },
  { key: 'downloads', label: 'Download Requests', to: '#org-downloads' },
  { key: 'leave', label: 'Leave Requests', to: '#org-leave' },
  { key: 'activity', label: 'Activity & Audit', to: '#org-activity' },
  { key: 'notifications', label: 'Notifications', to: '/dashboard/notifications' },
]

export const MODERATOR_SECTIONS: SectionLink[] = [
  { key: 'overview', label: 'Overview', to: '/moderator' },
  { key: 'users', label: 'Organizational Users', to: '/moderator/members' },
  { key: 'gallery', label: 'Image Gallery & Uploads', to: '/moderator/batches' },
  { key: 'quality', label: 'Image Quality Review', to: '/moderator/queue' },
  { key: 'downloads', label: 'Download Requests', to: '/moderator/download-requests' },
  { key: 'leave', label: 'Leave Requests', to: '/moderator/leave-requests' },
  { key: 'notifications', label: 'Notifications', to: '/moderator/notifications' },
  { key: 'audit', label: 'Activity & Audit', to: '/moderator/audit' },
]

const linkClass = (active: boolean) =>
  `whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${active ? 'bg-accent/15 border-accent/30 text-accent' : 'bg-surface-mute border-line text-ink-mute hover:text-ink'}`

/**
 * One consistent strip across the panel: which organization, the plan and seats used (read-only, real fields), and the sections the person may open.
 * The owner's sections are anchors on their one page; the moderator's are the portal's pages. It scrolls sideways on a phone instead of wrapping.
 */
export function OrganizationSectionBar({ role, organizationId, name, plan, usage, limits }: {
  role: 'owner' | 'moderator'
  organizationId: number | null
  name: string
  plan?: string
  /** The owner's page already has these; the moderator's bar reads them itself. */
  usage?: PlanUsage
  limits?: PlanLimits
}) {
  const [fetched, setFetched] = useState<{ plan: string; usage?: PlanUsage; limits?: PlanLimits } | null>(null)
  useEffect(() => {
    if (role !== 'moderator' || organizationId === null) return
    let active = true
    getOrganization(organizationId).then(d => { if (active) setFetched({ plan: d.plan, usage: d.usage, limits: d.limits }) }).catch(() => { /* the strip still navigates without the figures */ })
    return () => { active = false }
  }, [role, organizationId])
  const shownPlan = plan ?? fetched?.plan
  const shownUsage = usage ?? fetched?.usage
  const shownLimits = limits ?? fetched?.limits
  const seats = userSeats(shownUsage, shownLimits)
  const links = role === 'owner' ? OWNER_SECTIONS : MODERATOR_SECTIONS

  return (
    <nav aria-label="Organization sections" data-testid="org-section-bar" className="fc-card p-3 space-y-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
        <Building2 className="w-4 h-4 text-accent" aria-hidden />
        <span className="text-sm font-bold text-ink" data-testid="org-bar-name">{name}</span>
        <span className="text-[10px] font-bold uppercase tracking-widest text-ink-faint">{role === 'owner' ? 'Owner' : 'Moderator'}</span>
        {shownPlan && <span className="text-xs text-ink-mute capitalize" data-testid="org-bar-plan">{shownPlan} plan</span>}
        {seats && <span className={`text-xs ${seats.full ? 'text-[#F59E0B]' : 'text-ink-mute'}`} data-testid="org-bar-seats">{seatSummary(shownUsage, shownLimits)}</span>}
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1" role="list">
        {links.map(link => (
          <div key={link.key} role="listitem" className="shrink-0">
            {link.to.startsWith('#')
              ? <a href={link.to} className={linkClass(false)} data-testid={`org-link-${link.key}`}>{link.label}</a>
              : <NavLink to={link.to} end={link.to === '/moderator'} className={({ isActive }) => linkClass(isActive)} data-testid={`org-link-${link.key}`}>{link.label}</NavLink>}
          </div>
        ))}
      </div>
    </nav>
  )
}
