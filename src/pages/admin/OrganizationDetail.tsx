import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Building2, Info } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader'
import { ChartCard } from '../../components/ui/ChartCard'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { AsyncGate } from '../../components/admin/AsyncGate'
import { AccountBadges, ResendSetupLink, SignInLine } from '../../components/admin/AccountHealth'
import { InvitationStatusChip, OwnerInvitationPanel } from '../../components/admin/OwnerInvitationPanel'
import { getAdminOrganization, isWaitingForOwner, type AdminOrganization } from '../../lib/api/adminOrganizations'
import { listAdminUsersPage, type AdminUser } from '../../lib/api/adminUsers'
import { seatSummary, userSeats } from '../../lib/seats'
import { useApiResource } from '../../lib/useApiResource'
import { formatDate } from '../../lib/utils'

const labelClass = 'text-[10px] font-bold uppercase tracking-widest text-ink-faint'
const SCOPE_WORDS = { own_members: 'Only the members they invited, and members nobody invited', organization: 'Every member of the organization' } as const
const PAGES_TO_READ = 5

function statusBadge(status: string) {
  if (status === 'active') return <StatusBadge status="success" label="Active" />
  if (status === 'pending_owner') return <StatusBadge status="info" label="Waiting for owner" />
  return <StatusBadge status="warning" label="Suspended" />
}

/** The moderators of this organization, from the administrator's own account list by their moderator memberships (the members list belongs to the organization's staff). */
async function moderatorsOf(organizationId: number, signal: AbortSignal): Promise<{ rows: AdminUser[]; reported: boolean }> {
  const rows: AdminUser[] = []
  let reported = false
  let anyModerator = false
  for (let page = 1; page <= PAGES_TO_READ; page++) {
    // Not filtered by account role: a moderator who joined by the owner's invitation keeps the account role "user"; the organization membership is what makes them one.
    const answer = await listAdminUsersPage({ page, pageSize: 100 }, signal)
    for (const user of answer.results) {
      anyModerator = true
      if (user.moderator_memberships !== undefined) reported = true
      if (user.moderator_memberships?.some(m => m.organization_id === organizationId)) rows.push(user)
    }
    if (!answer.next) break
  }
  return { rows, reported: reported || !anyModerator }          // with no moderator account at all there is nothing the server could have left out
}

/**
 * Admin → Organizations → Manage: one organization, read-only. Everything shown comes from the administrator's own API (owner, head counts,
 * capacity, settings, the owner's invitation, the organization's moderators). Members' names and photos belong to the organization's own
 * owner and moderators and are not shown here; a personal photo is never shown to anyone but its owner.
 */
export default function OrganizationDetail() {
  const params = useParams()
  const id = Number(params.id)
  const state = useApiResource<AdminOrganization | null>(signal => getAdminOrganization(id, signal), () => null, [id])
  const staff = useApiResource<{ rows: AdminUser[]; reported: boolean }>(signal => moderatorsOf(id, signal), () => ({ rows: [], reported: true }), [id])

  return (
    <div className="space-y-6 page-enter">
      <AsyncGate state={state} what="this organization">
        {org => org === null ? <p className="text-sm text-ink-mute">The organization details need the live API.</p> : (
          <>
            <PageHeader title={org.name} subtitle="Organization details (read-only). Changes to the name, plan and status are made from the Organizations list."
              action={<Link to="/admin/organizations" className="fc-btn-secondary !py-2 !px-4 text-xs inline-flex items-center gap-1.5"><ArrowLeft className="w-3.5 h-3.5" />Organizations</Link>} />

            <div className="flex flex-wrap items-center gap-3 text-xs text-ink-mute" data-testid="org-detail-head">
              {statusBadge(org.status)}
              <span className="capitalize">{org.plan} plan</span>
              <span>Created {formatDate(org.created_at)}</span>
              <span className="font-mono text-ink-faint">{org.slug}</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="fc-card p-5" data-testid="org-detail-owner">
                <span className={labelClass}>Owner</span>
                {org.owner ? <p className="text-base font-bold text-ink mt-1">{org.owner.username}</p>
                  : isWaitingForOwner(org) && org.owner_invitation
                    ? <div className="mt-1 space-y-1"><p className="text-sm font-semibold text-ink break-all">Invited: {org.owner_invitation.email}</p><InvitationStatusChip status={org.owner_invitation.status} /></div>
                    : <p className="text-sm text-ink-faint mt-1">No owner</p>}
              </div>
              <div className="fc-card p-5" data-testid="org-detail-capacity">
                <span className={labelClass}>Subscription & seat capacity</span>
                {userSeats(org.usage, org.limits)
                  ? <p className="text-base font-bold text-ink mt-1" data-testid="org-detail-seats">{seatSummary(org.usage, org.limits)}</p>
                  : <p className="text-sm text-ink-faint mt-1">Not reported by this server.</p>}
                <p className="text-[11px] text-ink-mute mt-1">
                  Moderators {org.usage?.moderators ?? '—'}{org.limits?.moderators != null ? ` of ${org.limits.moderators}` : ''} · Members {org.usage?.members ?? '—'}{org.limits?.members != null ? ` of ${org.limits.members}` : ''}
                </p>
              </div>
              <div className="fc-card p-5" data-testid="org-detail-people">
                <span className={labelClass}>People</span>
                <p className="text-base font-bold text-ink mt-1">{org.member_count ?? '—'} <span className="text-xs font-normal text-ink-mute">in the organization</span></p>
                <p className="text-[11px] text-ink-mute mt-1">{org.moderator_count ?? '—'} moderator{org.moderator_count === 1 ? '' : 's'}</p>
              </div>
            </div>

            <ChartCard title="Settings" subtitle="As the organization currently runs">
              <dl className="grid sm:grid-cols-3 gap-4 text-xs">
                <div><dt className="text-ink-faint">What a moderator sees</dt><dd className="font-semibold text-ink">{org.moderator_data_scope ? SCOPE_WORDS[org.moderator_data_scope] : '—'}</dd></div>
                <div><dt className="text-ink-faint">Download approval</dt><dd className="font-semibold text-ink">{org.download_approval_required === undefined ? '—' : org.download_approval_required ? 'Required: a moderator approves each download' : 'Not required'}</dd></div>
                <div><dt className="text-ink-faint">An approval lasts</dt><dd className="font-semibold text-ink">{org.download_approval_required ? `${org.download_grant_hours ?? 24} hours` : '—'}</dd></div>
              </dl>
            </ChartCard>

            {org.owner_invitation && (
              <ChartCard title="Owner invitation" subtitle="Where it stands, and Resend or Cancel while the organization waits for its owner">
                <OwnerInvitationPanel organizationId={org.id} organizationName={org.name} initial={org.owner_invitation} onChanged={state.reload} />
              </ChartCard>
            )}

            <ChartCard title="Moderators" subtitle="Who can review this organization’s photos and whether they can sign in">
              <AsyncGate state={staff} what="the moderators">
                {({ rows, reported }) => !reported ? (
                  <p className="text-xs text-ink-faint flex items-center gap-2"><Info className="w-4 h-4" />This server does not report which organization a moderator belongs to. {org.moderator_count ?? 0} moderator(s) are counted above.</p>
                ) : rows.length === 0 ? (
                  <p className="text-xs text-ink-faint" data-testid="org-detail-no-moderators">No moderator is assigned to this organization yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full fc-table text-left">
                      <thead><tr><th>Moderator</th><th>Status</th></tr></thead>
                      <tbody>
                        {rows.map(user => {
                          const here = user.moderator_memberships?.find(m => m.organization_id === org.id)
                          return (
                            <tr key={user.id} data-testid={`org-detail-mod-${user.id}`}>
                              <td className="text-sm text-ink"><span className="font-semibold">{user.username}</span><span className="block text-xs text-ink-mute break-all">{user.email}</span>
                                {here && <span className="block text-[10px] text-ink-faint">Membership here: {here.status}</span>}</td>
                              <td className="max-w-[320px]"><AccountBadges health={user} /><SignInLine health={user} /><ResendSetupLink userId={user.id} email={user.email} health={user} /></td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </AsyncGate>
            </ChartCard>

            <p className="text-[11px] text-ink-faint flex items-start gap-2"><Building2 className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />Members and their organization photos are managed by this organization’s owner and moderators. Personal workspaces and personal photos are never shown here.</p>
          </>
        )}
      </AsyncGate>
    </div>
  )
}
