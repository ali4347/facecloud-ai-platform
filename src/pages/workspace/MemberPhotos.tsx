import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckSquare, FileDown, Loader2, Square, Upload } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader'
import { AuthedImage } from '../../components/ui/AuthedImage'
import { RequestDownloadDialog, type RequestCandidate } from '../../components/downloads/RequestDownloadDialog'
import { getImageThumbnail, listMyImages, type ImageListItem } from '../../lib/api/images'
import { displayName } from '../../lib/api/organizations'
import { messageFor } from '../../lib/useApiResource'
import { useMemberOrganization } from '../../lib/memberWorkspace'

const PAGE = 48

/** How the review of a photo reads to the person who uploaded it. */
export function reviewState(photo: Pick<ImageListItem, 'display_status'>): { label: string; tone: string } {
  switch (photo.display_status) {
    case 'accepted': case 'completed': return { label: 'Accepted', tone: 'text-[#10B981] border-[#10B981]/30 bg-[#10B981]/10' }
    case 'rejected': case 'failed': return { label: 'Rejected', tone: 'text-[#F87171] border-[#EF4444]/30 bg-[#EF4444]/10' }
    case 'needs_review': return { label: 'With the moderator', tone: 'text-[#F59E0B] border-[#F59E0B]/30 bg-[#F59E0B]/10' }
    default: return { label: 'Processing', tone: 'text-ink-mute border-line bg-surface-mute' }
  }
}

/**
 * The organization user's photos in their organization. Nothing here downloads a file: the person picks photos and sends one
 * download request; the organization's moderator (or owner) decides it, and approved photos are fetched from Download Requests.
 */
export default function MemberPhotos() {
  const org = useMemberOrganization()
  const [photos, setPhotos] = useState<ImageListItem[]>([])
  const [count, setCount] = useState(0)
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [asking, setAsking] = useState<RequestCandidate[] | null>(null)
  const [notice, setNotice] = useState('')

  const load = useCallback(async (next: number, signal?: AbortSignal) => {
    setLoading(true); setError('')
    try {
      const result = await listMyImages({ organization: org.id, page: next, pageSize: PAGE }, signal)
      setPhotos(cur => (next === 1 ? result.results : [...cur, ...result.results])); setCount(result.count); setPage(next)
    } catch (caught) { if (!signal?.aborted) setError(messageFor(caught)) } finally { if (!signal?.aborted) setLoading(false) }
  }, [org.id])
  useEffect(() => { const c = new AbortController(); void load(1, c.signal); return () => c.abort() }, [load])

  const toggle = (id: number) => setPicked(cur => { const next = new Set(cur); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const ask = () => setAsking(photos.filter(p => picked.has(p.id)).map(p => ({ id: p.id, name: p.original_name, organizationId: org.id })))

  return (
    <div className="space-y-6 page-enter">
      <PageHeader title="Organization photos" subtitle={`Your photos in ${displayName(org)}. The moderator reviews each one; to download, pick photos and send a request.`}
        action={<Link to="/workspace/upload" className="fc-btn-primary !py-2.5 !px-4 text-xs font-bold"><Upload className="w-4 h-4" /> Upload</Link>} />

      {notice && <p role="status" className="p-3 rounded-2xl text-xs bg-[#10B981]/10 border border-[#10B981]/25 text-[#10B981]">{notice} <Link to="/workspace/download-requests" className="font-bold underline">See your requests</Link></p>}
      {error && <p role="alert" className="p-3 rounded-2xl text-xs bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#F87171]">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-ink-mute">{count} photo{count === 1 ? '' : 's'}{picked.size ? ` · ${picked.size} picked` : ''}</p>
        <button type="button" disabled={picked.size === 0} onClick={ask} className="fc-btn-primary !py-2 !px-4 text-xs font-bold disabled:opacity-50" data-testid="request-download">
          <FileDown className="w-4 h-4" /> Request download{picked.size ? ` (${picked.size})` : ''}
        </button>
      </div>

      {loading && photos.length === 0 ? <div className="py-16 text-center"><Loader2 className="w-6 h-6 mx-auto animate-spin text-ink-faint" /></div>
        : photos.length === 0 ? (
          <div className="fc-card p-10 text-center"><p className="text-sm text-ink">No photos here yet.</p>
            <Link to="/workspace/upload" className="mt-3 inline-block text-xs font-bold text-accent hover:underline">Upload photos to {displayName(org)}</Link></div>
        ) : (
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3" data-testid="member-photos">
            {photos.map(photo => {
              const state = reviewState(photo)
              const on = picked.has(photo.id)
              return (
                <li key={photo.id}>
                  <button type="button" onClick={() => toggle(photo.id)} aria-pressed={on} aria-label={`${on ? 'Unpick' : 'Pick'} ${photo.original_name}`}
                    className={`w-full text-left fc-card p-2 transition-colors cursor-pointer ${on ? 'border-accent ring-1 ring-accent/40' : ''}`}>
                    <div className="relative aspect-square rounded-xl overflow-hidden bg-surface-mute">
                      <AuthedImage load={signal => getImageThumbnail(photo.id, 256, signal)} cacheKey={`member-thumb-${photo.id}`} alt={photo.original_name} className="w-full h-full object-cover !border-0" />
                      <span className="absolute top-1.5 left-1.5 text-accent">{on ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-white/80" />}</span>
                    </div>
                    <p className="mt-2 text-[11px] font-semibold text-ink truncate">{photo.original_name}</p>
                    <span className={`mt-1 inline-block text-[10px] font-bold px-2 py-0.5 rounded-full border ${state.tone}`}>{state.label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

      {photos.length < count && (
        <div className="text-center"><button type="button" disabled={loading} onClick={() => void load(page + 1)} className="fc-btn-secondary !py-2 !px-4 text-xs font-bold disabled:opacity-60">{loading ? 'Loading…' : 'Load more'}</button></div>
      )}

      {asking && (
        <RequestDownloadDialog candidates={asking} organizationNames={{ [org.id]: displayName(org) }} onClose={() => setAsking(null)}
          onCreated={() => { setAsking(null); setPicked(new Set()); setNotice('Your download request was sent to the moderator.') }} />
      )}
    </div>
  )
}
