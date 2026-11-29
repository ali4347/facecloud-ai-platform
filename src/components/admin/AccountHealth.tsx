import { useState } from 'react'
import { Send } from 'lucide-react'
import { StatusBadge } from '../ui/StatusBadge'
import { sendAdminPasswordReset } from '../../lib/api/adminUsers'
import { accountBadges, canResendSetupLink, moderatorPortalNote, resendFailed, resendSucceeded, signInSummary, type HealthInput } from '../../lib/accountHealth'

/** The separate facts about one account as distinct badges (a single "Active" hid that a person could not sign in). */
export function AccountBadges({ health, only }: { health: HealthInput; only?: string[] }) {
  const badges = accountBadges(health).filter(b => !only || only.includes(b.key))
  return (
    <div className="flex flex-wrap gap-1.5" data-testid="account-badges">
      {badges.map(b => <span key={b.key} title={b.title} data-testid={`badge-${b.key}`}><StatusBadge status={b.tone} label={b.label} dot={false} /></span>)}
    </div>
  )
}

/** "Ready to sign in" or "Cannot sign in yet: reasons". Nothing at all from an older backend. */
export function SignInLine({ health }: { health: Pick<HealthInput, 'login_ready' | 'login_blockers'> & Partial<Pick<HealthInput, 'moderator_portal_ready'>> }) {
  const summary = signInSummary(health)
  if (!summary) return null
  const portal = moderatorPortalNote(health)
  return (
    <>
      <p data-testid="signin-summary" className={`text-[11px] font-semibold mt-1 ${summary.ready ? 'text-[#34D399]' : 'text-[#FCD34D]'}`}>{summary.text}</p>
      {portal && <p data-testid="moderator-portal-note" className="text-[11px] font-semibold text-[#FCD34D]">{portal}</p>}
    </>
  )
}

/**
 * "Resend setup link": e-mails the person a link to choose a password (POST …/password-reset/). Shown when the person still has no password
 * or the last setup e-mail did not go out, or when the administrator asks (`always`). The answer never contains the link: it only says sent or failed.
 */
export function ResendSetupLink({ userId, email, health, always = false, onDone }: {
  userId: number; email: string; health: HealthInput; always?: boolean
  /** Told the sentence after a successful send (the list is usually re-read then, which would drop this row's own message). */
  onDone?: (message: string) => void
}) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ text: string; bad?: boolean } | null>(null)
  const offered = always ? !health.is_suspended && health.is_active : canResendSetupLink(health)
  if (!offered && !result) return null
  const send = async () => {
    setBusy(true); setResult(null)
    try { const answer = await sendAdminPasswordReset(userId); const text = resendSucceeded(answer, email); setResult({ text }); onDone?.(text) }
    catch (caught) { setResult({ text: resendFailed(caught), bad: true }) } finally { setBusy(false) }
  }
  return (
    <div className="mt-1.5 space-y-1">
      {offered && (
        <button type="button" disabled={busy} onClick={() => void send()} data-testid={`resend-${userId}`}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FB923C] hover:underline cursor-pointer disabled:opacity-50"><Send className="w-3 h-3" />{busy ? 'Sending…' : 'Resend setup link'}</button>
      )}
      {result && <p role={result.bad ? 'alert' : 'status'} data-testid={`resend-result-${userId}`} className={`text-[11px] max-w-[260px] ${result.bad ? 'text-[#F87171]' : 'text-[#34D399]'}`}>{result.text}</p>}
    </div>
  )
}
