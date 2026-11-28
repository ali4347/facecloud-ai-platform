import type { OrgInvitation } from './api/organizations'

/** True when the invitation exists but the e-mail was not accepted by the mail server. An older backend sends no status: then nothing is claimed. */
export const emailNotSent = (invitation: Pick<OrgInvitation, 'email_status'> | null | undefined): boolean => invitation?.email_status === 'failed'

/** What to tell the person who just invited (or resent): sent, or saved-but-not-sent with the way forward. Never claims delivery. */
export function inviteOutcome(invitation: Pick<OrgInvitation, 'email_status'> | null | undefined, email: string, resent = false): { text: string; bad: boolean } {
  if (emailNotSent(invitation)) return { text: `The invitation to ${email} is saved, but the e-mail could not be sent. Resend it once the mail server works, or give them another way to reach you.`, bad: true }
  return { text: resent ? `Invitation sent again to ${email}.` : `Invitation sent to ${email}.`, bad: false }
}
