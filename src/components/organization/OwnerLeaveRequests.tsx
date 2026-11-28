import { useEffect, useState } from 'react'
import { ChartCard } from '../ui/ChartCard'
import { listLeaveRequests, type LeaveRequest } from '../../lib/api/leave'
import { LEAVE_STATUS_LABEL } from '../../lib/leave'
import { formatDateTime } from '../../lib/utils'

/**
 * The owner's read-only view of the organization's leave requests (the same API the moderator's page uses; the owner may read, a moderator decides).
 * The moderator portal is not the owner's place to sign in, so this lives on the owner's own organization page. Nothing here changes anything.
 * A pending request is listed first. If the list cannot be loaded the card says so quietly: the rest of the page does not depend on it.
 */
export function OwnerLeaveRequests({ organizationId }: { organizationId: number }) {
  const [requests, setRequests] = useState<LeaveRequest[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    listLeaveRequests(organizationId, 'all')
      .then(rows => { if (active) { setRequests([...rows].sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.submitted_at.localeCompare(a.submitted_at))); setFailed(false) } })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [organizationId])

  return (
    <ChartCard title="Leave requests" subtitle="Members who asked to leave. Your moderator decides each one; you can read them here.">
      <div data-testid="owner-leave-requests">
        {failed && <p className="text-xs text-ink-faint">The leave requests could not be loaded just now.</p>}
        {!failed && requests === null && <p className="text-xs text-ink-faint">Loading…</p>}
        {!failed && requests !== null && requests.length === 0 && <p className="text-xs text-ink-faint">No member has asked to leave.</p>}
        {!failed && requests !== null && requests.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full fc-table text-left">
              <thead><tr><th>Member</th><th>Requested</th><th>Reason</th><th>Status</th></tr></thead>
              <tbody>
                {requests.map(request => (
                  <tr key={request.id} data-testid={`owner-leave-row-${request.id}`}>
                    <td className="text-sm text-ink">{request.member.full_name || request.member.username}<span className="block text-[10px] text-ink-faint whitespace-nowrap">{request.member.email}</span></td>
                    <td className="text-xs text-ink-soft whitespace-nowrap">{formatDateTime(request.submitted_at)}</td>
                    <td className="text-xs text-ink-mute max-w-[16rem]">{request.reason ? `“${request.reason}”` : '—'}</td>
                    <td className="text-xs text-ink-soft">
                      {LEAVE_STATUS_LABEL[request.status]}
                      {request.status !== 'pending' && request.decision_reason && <span className="block text-[10px] text-ink-faint">“{request.decision_reason}”</span>}
                      {request.admin_override && <span className="block text-[10px] text-ink-faint">Decided by the administrator</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </ChartCard>
  )
}
