import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Building2, ClipboardCheck, FileDown, LogOut, Mail, ShieldCheck, Users } from 'lucide-react'
import { ChartCard } from '../../components/ui/ChartCard'
import { listOrgAuditPage, type OrgAuditEvent } from '../../lib/api/moderatorConsole'
import { useOwnerPanel } from '../../lib/ownerPanel'
import { userSeats } from '../../lib/seats'
import { formatDateTime } from '../../lib/utils'
import { OwnerFrame } from './OwnerFrame'

const labelClass = 'text-[10px] font-bold uppercase tracking-widest text-ink-faint'
const PLAN_NAME: Record<string, string> = { free: 'Free', team: 'Team', enterprise: 'Enterprise' }

/** The owner's first screen: how full the organization is, who moderates it, what waits for a decision, and what happened lately. */
export default function OwnerOverview() {
  const { id, org, detail, members, invites, moderators, moderatorLimit, tooManyModerators, suspended } = useOwnerPanel()
  const [audit, setAudit] = useState<OrgAuditEvent[]>([])

  useEffect(() => {
    if (suspended) return
    let active = true
    listOrgAuditPage(id, {}, 1).then(page => { if (active) setAudit(page.results.slice(0, 6)) }).catch(() => { /* the activity card just stays empty */ })
    return () => { active = false }
  }, [id, suspended])

  const seats = userSeats(detail?.usage, detail?.limits)
  const activeUsers = members.filter(m => m.status === 'active').length
  const plan = PLAN_NAME[detail?.plan ?? org.plan] ?? org.plan
  const cards = [
    { key: 'users', label: 'Users', value: seats && seats.limit !== null ? `${seats.used} / ${seats.limit}` : String(activeUsers),
      note: seats ? (seats.full ? 'Full: no free place' : seats.remaining !== null ? `${seats.remaining} left` : '') : '', warn: Boolean(seats?.full), icon: Users },
    { key: 'moderator', label: 'Moderator', value: moderatorLimit !== null ? `${moderators.length} of ${moderatorLimit}` : String(moderators.length),
      note: moderators.length === 0 ? 'Not appointed yet' : moderators.map(m => m.user.username).join(', '), warn: tooManyModerators, icon: ShieldCheck },
    { key: 'waiting', label: 'Waiting to join', value: String(invites.length), note: invites.length ? 'Invitations not accepted yet' : '', warn: false, icon: Mail },
    { key: 'plan', label: 'Plan', value: plan, note: seats?.limit != null ? `Up to ${seats.limit} users` : '', warn: false, icon: Building2 },
  ]

  return (
    <OwnerFrame title="Overview" subtitle="Your organization at a glance">
      {tooManyModerators && (
        <div role="alert" data-testid="too-many-moderators" className="p-4 rounded-2xl text-sm bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-ink-soft flex gap-3">
          <AlertTriangle className="w-5 h-5 text-[#F59E0B] flex-shrink-0" />
          <div>
            <p className="font-semibold text-ink">Your organization has {moderators.length} moderators; it may have {moderatorLimit}.</p>
            <p className="text-xs mt-1">Choose the moderator who stays. The others become ordinary users of the organization: nobody loses their account or photos.</p>
            <Link to="/owner/moderator" className="mt-2 inline-block text-xs font-bold text-accent hover:underline">Choose the moderator</Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" data-testid="owner-stats">
        {cards.map(card => (
          <div key={card.key} data-testid={`owner-card-${card.key}`} className="fc-card p-5 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className={labelClass}>{card.label}</span>
              <p className="text-xl font-bold text-ink mt-1">{card.value}</p>
              {card.note && <p className={`text-[11px] mt-0.5 truncate ${card.warn ? 'text-[#F59E0B]' : 'text-ink-faint'}`}>{card.note}</p>}
            </div>
            <card.icon className="w-5 h-5 text-accent flex-shrink-0" />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { to: '/owner/queue', label: 'Review photos', text: 'Approve or reject the photos your users upload', icon: ClipboardCheck },
          { to: '/owner/download-requests', label: 'Download requests', text: 'Decide who may download which photos', icon: FileDown },
          { to: '/owner/leave-requests', label: 'Leave requests', text: 'Users who asked to leave the organization', icon: LogOut },
        ].map(item => (
          <Link key={item.to} to={item.to} className="fc-card p-5 flex gap-3 items-start hover:border-accent/40 transition-colors">
            <item.icon className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
            <div><p className="text-sm font-bold text-ink">{item.label}</p><p className="text-xs text-ink-mute mt-0.5">{item.text}</p></div>
          </Link>
        ))}
      </div>

      <ChartCard title="Recent activity" subtitle="What the moderator and you did in this organization">
        {audit.length === 0 ? <p className="text-xs text-ink-faint py-4">Nothing has happened yet.</p> : (
          <ul className="space-y-3">
            {audit.map(e => (
              <li key={e.id} className="flex gap-3 text-xs"><div className="w-1.5 h-1.5 mt-1.5 rounded-full bg-accent flex-shrink-0" />
                <div className="min-w-0"><p className="text-ink"><span className="font-semibold">{e.actor_name}</span> {e.message.charAt(0).toLowerCase() + e.message.slice(1)}</p>
                  <p className="text-[10px] font-mono text-ink-faint">{formatDateTime(e.created_at)}</p></div></li>
            ))}
          </ul>
        )}
        <Link to="/owner/audit" className="mt-4 inline-block text-xs font-bold text-accent hover:underline">All activity</Link>
      </ChartCard>
    </OwnerFrame>
  )
}
