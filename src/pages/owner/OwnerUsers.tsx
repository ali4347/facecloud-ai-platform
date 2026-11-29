import { useState } from 'react'
import { Loader2, RefreshCw, Trash2, UserPlus, X } from 'lucide-react'
import { ChartCard } from '../../components/ui/ChartCard'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import {
  cancelOrgInvitation, inviteOrgMember, removeOrgMember, resendOrgInvitation, setOrgMemberRole, setOrgMemberStatus, type OrgInvitation, type OrgMembership,
} from '../../lib/api/organizations'
import { getSession } from '../../lib/session'
import { ROLE_LABEL, useOwnerPanel } from '../../lib/ownerPanel'
import { userSeats } from '../../lib/seats'
import { emailNotSent, inviteOutcome } from '../../lib/invitationEmail'
import { formatDate, formatDateTime } from '../../lib/utils'
import { OwnerFrame } from './OwnerFrame'

const labelClass = 'text-[10px] font-bold uppercase tracking-widest text-ink-faint'
const tone = (status: string) => (status === 'active' ? 'success' : status === 'suspended' ? 'error' : 'warning')

/** Everyone in the organization, the invitations still waiting, and inviting someone new. */
export default function OwnerUsers() {
  const { id, org, detail, members, invites, loading, busy, act, moderatorTaken } = useOwnerPanel()
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'member' | 'moderator'>('member')
  const [removing, setRemoving] = useState<OrgMembership | null>(null)
  const myEmail = (getSession()?.email ?? '').toLowerCase()
  const seats = userSeats(detail?.usage, detail?.limits)
  const full = Boolean(seats?.full)
  const blocked = full || (role === 'moderator' && moderatorTaken)

  const invite = async (e: React.FormEvent) => {
    e.preventDefault()
    const sentTo = email.trim()
    if (await act('invite', () => inviteOrgMember(id, sentTo, role), result => inviteOutcome(result as OrgInvitation, sentTo))) setEmail('')
  }

  return (
    <OwnerFrame title="Users" subtitle={seats?.limit != null ? `${seats.used} of ${seats.limit} places used on your plan` : 'Everyone in your organization'}>
      <ChartCard title="Add a user" subtitle="They get an e-mail with a link; someone without a FaceCloud account creates one from it">
        <form onSubmit={invite} className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5 flex-1 min-w-[14rem]">
            <label htmlFor="owner-invite-email" className={labelClass}>Email address</label>
            <input id="owner-invite-email" type="email" className="fc-input" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@company.com" required />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="owner-invite-role" className={labelClass}>Role</label>
            <select id="owner-invite-role" className="fc-input text-ink" value={role} onChange={e => setRole(e.target.value as 'member' | 'moderator')}>
              <option value="member">User (uploads photos)</option>
              <option value="moderator" disabled={moderatorTaken}>Moderator (reviews photos){moderatorTaken ? ' — already appointed' : ''}</option>
            </select>
          </div>
          <button type="submit" disabled={busy === 'invite' || blocked} className="fc-btn-primary !py-3 !px-5 text-xs font-bold disabled:opacity-60"><UserPlus className="w-4 h-4" /> {busy === 'invite' ? 'Sending…' : 'Send invitation'}</button>
        </form>
        {full && <p className="mt-3 text-xs text-[#F59E0B]">Your {org.plan} plan is full ({seats?.limit} users). Waiting invitations also hold a place. Cancel one, or ask the FaceCloud administrator for a larger plan.</p>}
        {!full && role === 'moderator' && moderatorTaken && <p className="mt-3 text-xs text-[#F59E0B]">Your organization already has its moderator (or a moderator invitation is waiting). Change it on the Moderator page.</p>}
      </ChartCard>

      <ChartCard title="Users" subtitle="Everyone in the organization">
        {loading && members.length === 0 ? <div className="py-8 text-center"><Loader2 className="w-5 h-5 mx-auto animate-spin text-ink-faint" /></div> : (
          <div className="overflow-x-auto">
            <table className="w-full fc-table text-left" data-testid="owner-users-table">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Joined</th><th>Actions</th></tr></thead>
              <tbody className="divide-y divide-line">
                {members.map(m => {
                  const me = m.user.email.toLowerCase() === myEmail
                  const locked = m.role === 'owner' || me
                  const working = busy === `m${m.id}`
                  const promoteBlocked = m.role !== 'moderator' && moderatorTaken
                  return (
                    <tr key={m.id}>
                      <td className="font-bold text-ink">{m.user.username}{me && <span className="ml-2 text-[10px] text-ink-faint">you</span>}</td>
                      <td className="text-ink-mute">{m.user.email}</td>
                      <td className="text-xs text-ink-soft">{ROLE_LABEL[m.role] ?? m.role}</td>
                      <td><StatusBadge status={tone(m.status)} label={m.status} dot={false} /></td>
                      <td className="text-ink-faint text-xs">{formatDate(m.created_at)}</td>
                      <td>
                        {locked ? <span className="text-[10px] text-ink-faint italic">{me ? 'This is you' : 'Owner'}</span> : (
                          <div className="flex flex-wrap gap-2">
                            <button type="button" disabled={working || promoteBlocked} title={promoteBlocked ? 'Your organization already has its moderator' : undefined}
                              onClick={() => act(`m${m.id}`, () => setOrgMemberRole(id, m.id, m.role === 'moderator' ? 'member' : 'moderator'), m.role === 'moderator' ? `${m.user.username} is now a user.` : `${m.user.username} is now the moderator.`)}
                              className="fc-btn-secondary !py-1 !px-2.5 text-[10px] disabled:opacity-50">{m.role === 'moderator' ? 'Make user' : 'Make moderator'}</button>
                            <button type="button" disabled={working} onClick={() => act(`m${m.id}`, () => setOrgMemberStatus(id, m.id, m.status === 'active' ? 'suspended' : 'active'), m.status === 'active' ? `${m.user.username} was deactivated.` : `${m.user.username} was reactivated.`)}
                              className="fc-btn-secondary !py-1 !px-2.5 text-[10px] disabled:opacity-50">{m.status === 'active' ? 'Deactivate' : 'Reactivate'}</button>
                            <button type="button" disabled={working} onClick={() => setRemoving(m)} aria-label={`Remove ${m.user.username}`} title="Remove from the organization" className="p-1.5 rounded-lg border border-red-500/10 bg-red-500/5 text-red-400 hover:text-red-300 disabled:opacity-50 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      {invites.length > 0 && (
        <ChartCard title="Waiting to join" subtitle="Invitations not accepted yet (each holds a place on your plan)">
          <ul className="divide-y divide-line">
            {invites.map(i => (
              <li key={i.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0"><p className="font-semibold text-ink break-all">{i.email}</p><p className="text-ink-faint">{ROLE_LABEL[i.role] ?? i.role} · invited {formatDate(i.created_at)} · expires {formatDateTime(i.expires_at)}</p>
                  {emailNotSent(i) && <p data-testid={`mail-failed-${i.id}`} className="mt-1 text-[#F59E0B] font-semibold">E-mail not sent</p>}</div>
                <div className="flex gap-2 flex-shrink-0">
                  <button type="button" disabled={busy === `i${i.id}`} aria-label={`Send the invitation to ${i.email} again`} title="Send the e-mail again" onClick={() => act(`i${i.id}`, () => resendOrgInvitation(id, i.id), result => inviteOutcome(result as OrgInvitation, i.email, true))} className="p-1.5 rounded-lg border border-line bg-surface-mute text-ink-soft hover:text-ink disabled:opacity-50 cursor-pointer"><RefreshCw className="w-3.5 h-3.5" /></button>
                  <button type="button" disabled={busy === `i${i.id}`} aria-label={`Cancel the invitation to ${i.email}`} title="Cancel the invitation" onClick={() => act(`i${i.id}`, () => cancelOrgInvitation(id, i.id), `The invitation to ${i.email} was cancelled.`)} className="p-1.5 rounded-lg border border-red-500/10 bg-red-500/5 text-red-400 hover:text-red-300 disabled:opacity-50 cursor-pointer"><X className="w-3.5 h-3.5" /></button>
                </div>
              </li>
            ))}
          </ul>
        </ChartCard>
      )}

      {removing && (
        <ConfirmDialog title="Remove from the organization" confirmLabel="Remove" busyLabel="Removing…" danger busy={busy === `m${removing.id}`} onCancel={() => setRemoving(null)}
          onConfirm={async () => { const m = removing; await act(`m${m.id}`, () => removeOrgMember(id, m.id), `${m.user.username} was removed.`); setRemoving(null) }}>
          <p>{removing.user.username} ({removing.user.email}) loses access to {org.name}. Their FaceCloud account is not deleted.</p>
        </ConfirmDialog>
      )}
    </OwnerFrame>
  )
}
