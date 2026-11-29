import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle, Loader2, Upload, X } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader'
import { ChartCard } from '../../components/ui/ChartCard'
import { uploadMultiple, uploadSingle } from '../../lib/api/images'
import { displayName } from '../../lib/api/organizations'
import { messageFor } from '../../lib/useApiResource'
import { useMemberOrganization } from '../../lib/memberWorkspace'

/** Upload into the organization: always filed under it (never the personal workspace), so its moderator reviews the photos. */
export default function MemberUpload() {
  const org = useMemberOrganization()
  const input = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(0)

  const add = (list: FileList | null) => { if (list) setFiles(cur => [...cur, ...Array.from(list).filter(f => f.type.startsWith('image/'))]); setSent(0); setError('') }
  const send = async () => {
    if (files.length === 0) return
    setBusy(true); setError('')
    try {
      // One photo goes through the single-photo upload; several in one batch.
      if (files.length === 1) await uploadSingle(files[0], { organizationId: org.id })
      else await uploadMultiple(files, { organizationId: org.id })
      setSent(files.length); setFiles([])
    } catch (caught) { setError(messageFor(caught)) } finally { setBusy(false) }
  }

  return (
    <div className="space-y-6 page-enter">
      <PageHeader title="Upload photos" subtitle={`Photos go to ${displayName(org)}. Its moderator reviews them; you see the result under Organization photos.`} />
      {sent > 0 && (
        <p role="status" className="p-3 rounded-2xl text-xs bg-[#10B981]/10 border border-[#10B981]/25 text-[#10B981] flex items-center gap-2">
          <CheckCircle className="w-4 h-4" /> {sent} photo{sent === 1 ? ' was' : 's were'} sent to {displayName(org)} for review. <Link to="/workspace/photos" className="font-bold underline">See your photos</Link>
        </p>
      )}
      {error && <p role="alert" className="p-3 rounded-2xl text-xs bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#F87171]">{error}</p>}
      <ChartCard title="Choose photos" subtitle="JPEG or PNG. They are uploaded into the organization only.">
        <input ref={input} type="file" accept="image/*" multiple className="hidden" onChange={e => { add(e.target.files); e.target.value = '' }} data-testid="member-file" />
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className="fc-btn-secondary !py-2.5 !px-4 text-xs font-bold disabled:opacity-60"><Upload className="w-4 h-4" /> Choose photos</button>
        {files.length > 0 && (
          <ul className="mt-4 divide-y divide-line text-xs">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="py-2 flex items-center justify-between gap-3"><span className="truncate text-ink">{f.name}</span>
                <button type="button" aria-label={`Remove ${f.name}`} disabled={busy} onClick={() => setFiles(cur => cur.filter((_, j) => j !== i))} className="text-ink-faint hover:text-ink"><X className="w-4 h-4" /></button></li>
            ))}
          </ul>
        )}
        <div className="mt-4">
          <button type="button" onClick={() => void send()} disabled={busy || files.length === 0} className="fc-btn-primary !py-2.5 !px-5 text-xs font-bold disabled:opacity-60">
            {busy ? <><Loader2 className="w-4 h-4 animate-spin" /> Uploading…</> : `Upload ${files.length || ''} to ${displayName(org)}`}
          </button>
        </div>
      </ChartCard>
    </div>
  )
}
