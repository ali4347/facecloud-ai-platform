import { useState } from 'react'
import { AlertTriangle, ShieldCheck, UserPlus } from 'lucide-react'
import { ChartCard } from '../../components/ui/ChartCard'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { inviteOrgMember, setOrgMemberRole, type OrgInvitation, type OrgMembership } from '../../lib/api/organizations'
import { useOwnerPanel } from '../../lib/ownerPanel'
import { inviteOutcome } from '../../lib/invitationEmail'
import { formatDate, formatDateTime } from '../../lib/utils'
import { OwnerFrame } from './OwnerFrame'

const labelClass = 'text-[10px] font-bold uppercase tracking-widest text-ink-faint'

/**
 * The organization's one moderator. The owner appoints them (by e-mail, or by choosing someone already in the organization),
 * replaces them, and, for an organization created before the one-moderator rule, chooses which of several stays.
 */
export default function OwnerModerator() {
  const { id, members, moderators, moderatorInvites, moderatorLimit, moderatorTaken, tooManyModerators, busy, act } = useOwnerPanel()
  const [email, setEmail] = useState('')
  const [promote, setPromote] = useState('')
  const [keeping, setKeeping] = useState<OrgMembership | null>(null)
  const users = members.filter(m => m.role === 'member' && m.status === 'active')

  const inviteModerator = async (e: React.FormEvent) => {
    e.preventDefault()
    const sentTo = email.trim()
    if (await act('mod-invite', () => inviteOrgMember(id, sentTo, 'moderator'), result => inviteOutcome(result as OrgInvitation, sentTo))) setEmail('')
  }
  const makeModerator = async () => {
    const m = users.find(u => String(u.id) === promote)
    if (!m) return
    if (await act('mod-promote', () => setOrgMemberRole(id, m.id, 'moderator'), `${m.user.username} is now the moderator.`)) setPromote('')
  }
  /** Keep one moderator: every other moderator becomes an ordinary user (nobody loses their account or photos). */
  const keepOnly = async (kept: OrgMembership) => {
    const others = moderators.filter(m => m.id !== kept.id)
    await act('mod-keep', async () => { for (const m of others) await setOrgMemberRole(id, m.id, 'member') },
      `${kept.user.username} stays the moderator; ${others.map(m => m.user.username).join(', ')} ${others.length === 1 ? 'is' : 'are'} now ${others.length === 1 ? 'a user' : 'users'}.`)
    setKeeping(null)
  }

  return (
    <OwnerFrame title="Moderator" subtitle={`Your organization has ${moderatorLimit === null ? 'a' : moderatorLimit === 1 ? 'one' : moderatorLimit} moderator${moderatorLimit === 1 || moderatorLimit === null ? '' : 's'}: they review your users' photos and requests`}>
      {tooManyModerators && (
        <div role="alert" data-testid="choose-moderator" className="p-4 rounded-2xl text-sm bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-ink-soft flex gap-3">
          <AlertTriangle className="w-5 h-5 text-[#F59E0B] flex-shrink-0" />
          <div><p className="font-semibold text-ink">Choose the moderator who stays.</p>
            <p className="text-xs mt-1">Your organization has {moderators.length} moderators; your plan allows {moderatorLimit}. Press “Keep this moderator” on one of them: the others become ordinary users. Nobody loses their account or photos.</p></div>
        </div>
      )}

      <ChartCard title={moderators.length > 1 ? 'Moderators' : 'Current moderator'} subtitle="Reviews photos, download requests and leave requests. You can do all of this yourself too.">
        {moderators.length === 0 && moderatorInvites.length === 0 && <p className="text-xs text-ink-mute py-2" data-testid="no-moderator">No moderator yet. Until you appoint one, you review everything yourself.</p>}
        <ul className="divide-y divide-line">
          {moderators.map(m => (
            <li key={m.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs" data-testid={`moderator-${m.id}`}>
              <div className="flex items-center gap-3 min-w-0"><ShieldCheck className="w-5 h-5 text-accent flex-shrink-0" />
                <div className="min-w-0"><p className="font-semibold text-ink">{m.user.username}</p><p className="text-ink-faint break-all">{m.user.email} · moderator since {formatDate(m.created_at)}</p></div></div>
              <div className="flex gap-2">
                {tooManyModerators && <button type="button" disabled={busy !== null} onClick={() => setKeeping(m)} className="fc-btn-primary !py-1.5 !px-3 text-[11px] font-bold disabled:opacity-50">Keep this moderator</button>}
                <button type="button" disabled={busy !== null} onClick={() => act(`m${m.id}`, () => setOrgMemberRole(id, m.id, 'member'), `${m.user.username} is now a user.`)} className="fc-btn-secondary !py-1.5 !px-3 text-[11px] font-bold disabled:opacity-50">Make user</button>
              </div>
            </li>
          ))}
          {moderatorInvites.map(i => (
            <li key={`i${i.id}`} className="py-3 text-xs"><p className="font-semibold text-ink break-all">{i.email}</p><p className="text-ink-faint">Invited as moderator · waiting for them to accept · expires {formatDateTime(i.expires_at)}</p></li>
          ))}
        </ul>
      </ChartCard>

      {!moderatorTaken && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <ChartCard title="Invite a moderator" subtitle="They get an e-mail link to verify the address and choose their own password">
            <form onSubmit={inviteModerator} className="space-y-3">
              <div className="space-y-1.5"><label htmlFor="mod-invite-email" className={labelClass}>Email address</label>
                <input id="mod-invite-email" type="email" className="fc-input" value={email} onChange={e => setEmail(e.target.value)} placeholder="moderator@company.com" required /></div>
              <button type="submit" disabled={busy === 'mod-invite'} className="fc-btn-primary !py-2.5 !px-5 text-xs font-bold disabled:opacity-60"><UserPlus className="w-4 h-4" /> {busy === 'mod-invite' ? 'Sending…' : 'Send moderator invitation'}</button>
            </form>
          </ChartCard>
          <ChartCard title="Or choose one of your users" subtitle="They keep their account and become the moderator at once">
            {users.length === 0 ? <p className="text-xs text-ink-faint">Nobody to choose yet: invite users first.</p> : (
              <div className="space-y-3">
                <div className="space-y-1.5"><label htmlFor="mod-promote" className={labelClass}>User</label>
                  <select id="mod-promote" className="fc-input text-ink" value={promote} onChange={e => setPromote(e.target.value)}>
                    <option value="">Choose…</option>
                    {users.map(u => <option key={u.id} value={u.id}>{u.user.username} ({u.user.email})</option>)}
                  </select></div>
                <button type="button" disabled={!promote || busy === 'mod-promote'} onClick={() => void makeModerator()} className="fc-btn-secondary !py-2.5 !px-5 text-xs font-bold disabled:opacity-60"><ShieldCheck className="w-4 h-4" /> Make moderator</button>
              </div>
            )}
          </ChartCard>
        </div>
      )}

      {keeping && (
        <ConfirmDialog title="Keep this moderator" confirmLabel="Keep and change the others" busyLabel="Saving…" busy={busy === 'mod-keep'} onCancel={() => setKeeping(null)} onConfirm={() => keepOnly(keeping)}>
          <p>{keeping.user.username} stays the moderator. {moderators.filter(m => m.id !== keeping.id).map(m => m.user.username).join(', ')} will become ordinary users of the organization.</p>
        </ConfirmDialog>
      )}
    </OwnerFrame>
  )
}
