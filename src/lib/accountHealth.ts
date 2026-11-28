import { ApiError } from './api/client'
import type { AdminUser, ModeratorMembership, SetupEmail } from './api/adminUsers'

/** What the administrator is told about one account. Every field is read from the backend; nothing is guessed. */
export type BadgeTone = 'success' | 'warning' | 'error' | 'info' | 'muted'
export interface HealthBadge { key: string; label: string; tone: BadgeTone; title?: string }

export const BLOCKER_WORDS: Record<string, string> = {
  inactive: 'the account is inactive',
  suspended: 'the account is suspended',
  email_unverified: 'the e-mail address is not verified',
  password_setup_pending: 'the person has not chosen a password yet',
  no_active_moderator_membership: 'there is no active moderator membership in an active organization',
}

/** The fields the badges need (an AdminUser, or the same names from a list row). */
export type HealthInput = Pick<AdminUser, 'role' | 'is_active' | 'is_suspended' | 'is_email_verified' | 'password_setup_pending' | 'login_ready' | 'login_blockers' | 'moderator_memberships' | 'setup_email'>

/** Active / Suspended / None for the organizations this account moderates (any status). `null` when the backend does not report memberships. */
export function membershipState(memberships: ModeratorMembership[] | undefined): { label: string; tone: BadgeTone; title: string } | null {
  if (!memberships) return null
  if (memberships.length === 0) return { label: 'Organization membership: None', tone: 'muted', title: 'Not a member of any shared organization' }
  const live = memberships.filter(m => m.status === 'active' && m.organization_status === 'active')
  const names = memberships.map(m => `${m.organization_name} (${m.status}${m.organization_status !== 'active' ? `, organization ${m.organization_status}` : ''})`).join(', ')
  if (live.length > 0) return { label: 'Organization membership: Active', tone: 'success', title: names }
  return { label: 'Organization membership: Suspended', tone: 'error', title: names }
}

export function setupEmailBadge(setup: SetupEmail | undefined): HealthBadge | null {
  if (!setup) return null
  const what = setup.kind === 'password_reset' ? 'Password link' : setup.kind === 'account_created' ? 'Setup' : 'Setup'
  const when = setup.at ? ` ${new Date(setup.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : ''
  if (setup.status === 'sent') return { key: 'setup-email', label: `${what} e-mail sent${when}`, tone: 'success', title: 'The mail server accepted it. That is not proof it reached the inbox.' }
  if (setup.status === 'failed') return { key: 'setup-email', label: `${what} e-mail failed${when}`, tone: 'error', title: 'The mail server did not accept it. Use Resend setup link.' }
  return { key: 'setup-email', label: 'Setup e-mail not sent', tone: 'muted' }
}

/** The distinct badges: account, e-mail, password, organization membership, setup e-mail. Absent backend fields add nothing. */
export function accountBadges(user: HealthInput): HealthBadge[] {
  const out: HealthBadge[] = []
  out.push(user.is_suspended ? { key: 'account', label: 'Account Suspended', tone: 'error' } : user.is_active ? { key: 'account', label: 'Account Active', tone: 'success' } : { key: 'account', label: 'Account Inactive', tone: 'warning' })
  out.push(user.is_email_verified ? { key: 'email', label: 'Email Verified', tone: 'success' } : { key: 'email', label: 'Email Unverified', tone: 'warning' })
  if (user.password_setup_pending === true) out.push({ key: 'password', label: 'Password setup pending', tone: 'warning', title: 'The person has no password of their own yet' })
  const membership = membershipState(user.moderator_memberships)
  if (membership && (user.role === 'moderator' || user.moderator_memberships!.length > 0)) out.push({ key: 'membership', label: membership.label, tone: membership.tone, title: membership.title })
  const setup = setupEmailBadge(user.setup_email)
  if (setup && (user.password_setup_pending === true || user.setup_email!.status !== 'none')) out.push(setup)
  return out
}

/** "Ready to sign in", or "Cannot sign in yet: …" with the backend's own reasons; `null` when an older backend does not say. */
export function signInSummary(user: Pick<AdminUser, 'login_ready' | 'login_blockers'>): { ready: boolean; text: string } | null {
  if (typeof user.login_ready !== 'boolean') return null
  if (user.login_ready) return { ready: true, text: 'Ready to sign in' }
  const reasons = (user.login_blockers ?? []).map(code => BLOCKER_WORDS[code] ?? code.replace(/_/g, ' '))
  return { ready: false, text: reasons.length ? `Cannot sign in yet: ${reasons.join('; ')}` : 'Cannot sign in yet' }
}

/** Resend is offered when the person still has to set a password, or the last setup e-mail failed; never for an account the server refuses. The administrator can always ask from the details dialog. */
export function canResendSetupLink(user: Pick<AdminUser, 'is_active' | 'is_suspended' | 'password_setup_pending' | 'setup_email'>): boolean {
  if (user.is_suspended || !user.is_active) return false
  // A person who chose their own password (self sign-up) has "no setup e-mail" and needs none; only a failed one, or a pending password, calls for a resend.
  return user.password_setup_pending === true || (user.setup_email?.status === 'failed' && user.password_setup_pending !== false)      // a failed e-mail no longer matters once they chose a password
}

/** What the answer of POST …/password-reset/ means for the administrator (never a link or a token). */
export function resendSucceeded(answer: { email?: string } | undefined, fallbackEmail: string): string {
  return `A setup link was sent to ${answer?.email || fallbackEmail}. It lets them choose a password. You never see the link.`
}

export function resendFailed(caught: unknown): string {
  const code = caught instanceof ApiError && caught.body && typeof caught.body === 'object' ? String((caught.body as Record<string, unknown>).code ?? '') : ''
  if (code === 'email_failed' || (caught instanceof ApiError && caught.status === 502)) return 'The e-mail could not be sent: the mail server did not accept it. Nothing changed. Check the e-mail settings and try again.'
  return caught instanceof Error && caught.message ? caught.message : 'The setup link could not be sent.'
}

/** True when the backend reports at least one of the new sign-in fields (an older backend sends none, and the screens then look as before). */
export function hasHealthFields(user: Partial<HealthInput>): boolean {
  return user.password_setup_pending !== undefined || user.login_ready !== undefined || user.login_blockers !== undefined
    || user.moderator_memberships !== undefined || user.setup_email !== undefined
}

/**
 * An account that signs in to the ordinary portal can still be refused by the moderator portal: its moderator memberships are all suspended
 * (or in a suspended organization). The backend's `login_ready` speaks for the ordinary sign-in, so this says the other half. `null` when it does not apply.
 */
export function moderatorPortalNote(user: Pick<AdminUser, 'login_ready' | 'moderator_memberships'>): string | null {
  const memberships = user.moderator_memberships
  if (user.login_ready !== true || !memberships || memberships.length === 0) return null
  if (memberships.some(m => m.status === 'active' && m.organization_status === 'active')) return null
  return 'Moderator sign-in is refused: no active moderator membership in an active organization.'
}
