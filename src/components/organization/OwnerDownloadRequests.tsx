import { useEffect, useState } from 'react'
import { ChartCard } from '../ui/ChartCard'
import { listOrgDownloadRequests } from '../../lib/api/moderatorConsole'
import type { DownloadRequestSummary } from '../../lib/api/downloads'
import { REQUEST_STATUS_LABEL, countsLine } from '../../lib/downloadApproval'
import { formatDateTime } from '../../lib/utils'

/**
 * The owner's read-only view of the organization's download requests (the same API the moderator's queue reads; only a moderator decides).
 * Hidden entirely when the organization does not ask for approval and nothing was ever requested, so an owner of such an organization sees no empty card.
 */
export function OwnerDownloadRequests({ organizationId, approvalRequired }: { organizationId: number; approvalRequired?: boolean }) {
  const [requests, setRequests] = useState<DownloadRequestSummary[] | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    listOrgDownloadRequests(organizationId, {})
      .then(rows => { if (active) { setRequests(rows); setFailed(false) } })
      .catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [organizationId])
  if (!failed && requests !== null && requests.length === 0 && approvalRequired === false) return null

  return (
    <ChartCard title="Download requests" subtitle="Members ask before downloading this organization’s photos. Your moderators decide each one; you can read them here.">
      <div data-testid="owner-download-requests">
        {failed && <p className="text-xs text-ink-faint">The download requests could not be loaded just now.</p>}
        {!failed && requests === null && <p className="text-xs text-ink-faint">Loading…</p>}
        {!failed && requests !== null && requests.length === 0 && <p className="text-xs text-ink-faint">Nobody has asked to download photos yet.</p>}
        {!failed && requests !== null && requests.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full fc-table text-left">
              <thead><tr><th>Request</th><th>Member</th><th>Photos</th><th>Sent</th><th>Status</th></tr></thead>
              <tbody>
                {requests.slice(0, 10).map(request => (
                  <tr key={request.id} data-testid={`owner-download-row-${request.id}`}>
                    <td className="text-xs text-ink-soft">#{request.id}</td>
                    <td className="text-sm text-ink">{request.requester.username}</td>
                    <td className="text-xs text-ink-mute whitespace-nowrap">{countsLine(request)}</td>
                    <td className="text-xs text-ink-soft whitespace-nowrap">{formatDateTime(request.created_at)}</td>
                    <td className="text-xs text-ink-soft">{REQUEST_STATUS_LABEL[request.status] ?? request.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {requests.length > 10 && <p className="text-[10px] text-ink-faint mt-2">Showing the latest 10 of {requests.length}.</p>}
          </div>
        )}
      </div>
    </ChartCard>
  )
}
