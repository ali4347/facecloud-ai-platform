import { signinHostNote } from '../../lib/signinHost'

/** A small muted line under a sign-in error on non-production hosts; renders nothing on the live site. */
export function SigninHostNote() {
  const note = signinHostNote()
  if (!note) return null
  return <span data-testid="signin-host-note" className="block mt-1.5 text-[11px] font-normal" style={{ color: 'rgb(var(--a-ink) / 0.5)' }}>{note}</span>
}
