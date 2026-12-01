import { useLocation } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import type { Portal } from '../../lib/portal'
import { sessionEndMessage, type SessionEndReason } from '../../lib/sessionPolicy'

/** The state a page passes to a sign-in page when the session it had ended. */
export interface SessionEndedState {
  sessionExpired?: boolean
  reason?: SessionEndReason
}

/** True when this sign-in page was opened because a session ended. */
function useSessionEnded(): SessionEndedState | null {
  const state = useLocation().state as SessionEndedState | null
  return state?.sessionExpired === true ? state : null
}

/** "You were signed out after 15 minutes of inactivity" (or why else the session ended), on a portal's sign-in page. */
export function SessionEndedNotice({ portal }: { portal: Portal }) {
  const ended = useSessionEnded()
  if (!ended) return null
  return (
    <div
      role="status"
      className="p-3 mb-5 rounded-2xl text-sm flex items-start gap-2.5"
      style={{
        background: 'rgba(245,158,11,0.08)',
        border: '1px solid rgba(245,158,11,0.25)',
        color: '#FCD34D',
      }}
    >
      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
      <span>{sessionEndMessage(ended.reason, portal)}</span>
    </div>
  )
}
