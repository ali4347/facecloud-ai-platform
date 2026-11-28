import { signinHostNote } from '../../lib/signinHost'

/**
 * The generic "account missing or wrong password" answer: the only one for which "this account may live on another server" is a possible reason.
 * Any other refusal ("this account does not have moderator access", suspended, unverified) proves the account exists here, so the line would mislead.
 */
export const isGenericCredentialError = (message: string): boolean => /invalid\s+(username|e-?mail|credentials)|incorrect\s+(username|password)|no active account/i.test(message)

/** A small muted line under a sign-in error on non-production hosts; renders nothing on the live site or for a refusal that proves the account exists. */
export function SigninHostNote({ error }: { error: string }) {
  if (!isGenericCredentialError(error)) return null
  const note = signinHostNote()
  if (!note) return null
  return <span data-testid="signin-host-note" className="block mt-1.5 text-[11px] font-normal" style={{ color: 'rgb(var(--a-ink) / 0.5)' }}>{note}</span>
}
