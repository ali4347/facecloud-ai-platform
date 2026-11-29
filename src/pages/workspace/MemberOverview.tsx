import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, Clock, FileDown, Images, Upload, XCircle } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader'
import { listMyImages, type ImageListItem } from '../../lib/api/images'
import { listMyDownloadRequests } from '../../lib/api/downloads'
import { displayName } from '../../lib/api/organizations'
import { useMemberOrganization } from '../../lib/memberWorkspace'

const labelClass = 'text-[10px] font-bold uppercase tracking-widest text-ink-faint'

/** The organization user's first screen: their photos in the organization and where they stand, and the requests they made. */
export default function MemberOverview() {
  const org = useMemberOrganization()
  const [photos, setPhotos] = useState<ImageListItem[] | null>(null)
  const [total, setTotal] = useState(0)
  const [pendingRequests, setPendingRequests] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    listMyImages({ organization: org.id, pageSize: 100 }, controller.signal)
      .then(page => { setPhotos(page.results); setTotal(page.count) })
      .catch(() => setPhotos([]))
    listMyDownloadRequests({ organization: org.id, status: 'pending' }, controller.signal)
      .then(rows => setPendingRequests(rows.length))
      .catch(() => { /* the card just shows 0 */ })
    return () => controller.abort()
  }, [org.id])

  const count = (...states: string[]) => (photos ?? []).filter(p => states.includes(p.display_status)).length
  const cards = [
    { key: 'total', label: 'My photos here', value: total, icon: Images },
    { key: 'review', label: 'In review', value: count('needs_review', 'queued', 'processing', 'uploaded'), icon: Clock },
    { key: 'accepted', label: 'Accepted', value: count('accepted', 'completed'), icon: CheckCircle },
    { key: 'rejected', label: 'Rejected', value: count('rejected', 'failed'), icon: XCircle },
  ]

  return (
    <div className="space-y-6 page-enter">
      <PageHeader title={displayName(org)} subtitle="Your organization workspace: photos you upload here are reviewed by its moderator, and downloads are requested, not taken directly." />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4" data-testid="member-stats">
        {cards.map(card => (
          <div key={card.key} data-testid={`member-card-${card.key}`} className="fc-card p-5 flex items-start justify-between gap-3">
            <div><span className={labelClass}>{card.label}</span><p className="text-xl font-bold text-ink mt-1">{photos === null ? '…' : card.value}</p></div>
            <card.icon className="w-5 h-5 text-accent flex-shrink-0" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { to: '/workspace/upload', label: 'Upload photos', text: 'Send photos to the organization for review', icon: Upload },
          { to: '/workspace/photos', label: 'Organization photos', text: 'Your photos here and their review result', icon: Images },
          { to: '/workspace/download-requests', label: 'Download requests', text: pendingRequests ? `${pendingRequests} waiting for the moderator` : 'Ask the moderator to download photos', icon: FileDown },
        ].map(item => (
          <Link key={item.to} to={item.to} className="fc-card p-5 flex gap-3 items-start hover:border-accent/40 transition-colors">
            <item.icon className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
            <div><p className="text-sm font-bold text-ink">{item.label}</p><p className="text-xs text-ink-mute mt-0.5">{item.text}</p></div>
          </Link>
        ))}
      </div>
    </div>
  )
}
