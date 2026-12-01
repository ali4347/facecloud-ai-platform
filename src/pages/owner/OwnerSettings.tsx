import { useEffect, useState } from 'react'
import { Download, Image as ImageIcon, Loader2, Save, Upload } from 'lucide-react'
import { ChartCard } from '../../components/ui/ChartCard'
import { AuthedImage } from '../../components/ui/AuthedImage'
import {
  deleteOrgLogo, downloadOrgExport, getOrgExport, getOrgLogoBlob, requestOrgExport, updateOwnOrganization, uploadOrgLogo, type ModeratorDataScope,
} from '../../lib/api/organizations'
import { saveBlob } from '../../lib/saveBlob'
import { messageFor } from '../../lib/useApiResource'
import { useOwnerPanel } from '../../lib/ownerPanel'
import { OwnerFrame } from './OwnerFrame'

const labelClass = 'text-[10px] font-bold uppercase tracking-widest text-ink-faint'

/** The organization's name, what its moderator sees, its branding, and a copy of its data. */
export default function OwnerSettings() {
  const { id, org, detail, reload, say } = useOwnerPanel()
  const [draft, setDraft] = useState({ name: '', scope: 'own_members' as ModeratorDataScope, brandName: '', accent: '' })
  const [saving, setSaving] = useState(false)
  const [logoBusy, setLogoBusy] = useState(false)
  const [exporting, setExporting] = useState(false)

  useEffect(() => {
    if (detail) setDraft({ name: detail.name, scope: detail.moderator_data_scope ?? 'own_members', brandName: detail.brand_name ?? '', accent: detail.brand_accent ?? '' })
  }, [detail])

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!detail) return
    setSaving(true)
    try {
      const patch: Parameters<typeof updateOwnOrganization>[1] = {}
      if (draft.name.trim() !== detail.name) patch.name = draft.name.trim()
      if (draft.scope !== (detail.moderator_data_scope ?? 'own_members')) patch.moderator_data_scope = draft.scope
      if (draft.brandName.trim() !== (detail.brand_name ?? '')) patch.brand_name = draft.brandName.trim()
      if (draft.accent.trim().toLowerCase() !== (detail.brand_accent ?? '')) patch.brand_accent = draft.accent.trim()
      if (Object.keys(patch).length === 0) { say('Nothing was changed.'); return }
      await updateOwnOrganization(id, patch)
      say('Saved.'); await reload()
    } catch (caught) { say(messageFor(caught), true) } finally { setSaving(false) }
  }

  const logo = async (work: () => Promise<unknown>, done: string) => {
    setLogoBusy(true)
    try { await work(); say(done); await reload() } catch (caught) { say(messageFor(caught), true) } finally { setLogoBusy(false) }
  }

  // Ask for the export, wait for it to be ready, then hand the file over.
  const exportData = async () => {
    setExporting(true)
    try {
      let job = await requestOrgExport(id)
      for (let tries = 0; job.status !== 'ready' && tries < 60; tries++) {
        if (job.status === 'failed' || job.status === 'expired') throw new Error(job.failure_reason || 'The export could not be made. Try again.')
        await new Promise(r => setTimeout(r, 2000))
        job = await getOrgExport(id, job.id)
      }
      if (job.status !== 'ready') throw new Error('The export is taking longer than expected. Try again in a minute.')
      saveBlob(await downloadOrgExport(id, job.id), `${org.slug ?? 'organization'}-export.json`, { announce: false })
      say('Your export was downloaded.')
    } catch (caught) { say(messageFor(caught), true) } finally { setExporting(false) }
  }

  return (
    <OwnerFrame title="Settings" subtitle="Name, what the moderator sees, branding and your data">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartCard title="Organization settings" subtitle="Who sees what inside your organization">
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-1.5"><label htmlFor="org-set-name" className={labelClass}>Name</label><input id="org-set-name" className="fc-input" value={draft.name} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} maxLength={150} required /></div>
            <div className="space-y-1.5">
              <label htmlFor="org-set-scope" className={labelClass}>What the moderator sees</label>
              <select id="org-set-scope" className="fc-input text-ink" value={draft.scope} onChange={e => setDraft(d => ({ ...d, scope: e.target.value as ModeratorDataScope }))}>
                <option value="own_members">The users they invited, and users nobody invited</option>
                <option value="organization">Every user of the organization</option>
              </select>
              <p className="text-[10px] text-ink-faint leading-relaxed">You always see everyone. The change applies at once.</p>
            </div>
            <button type="submit" disabled={saving} className="fc-btn-primary !py-2.5 !px-5 text-xs font-bold disabled:opacity-60"><Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save settings'}</button>
          </form>
        </ChartCard>

        <ChartCard title="Branding" subtitle="What your users see instead of the plain name">
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl border border-line bg-surface-mute flex items-center justify-center overflow-hidden flex-shrink-0">
                {detail?.logo_url
                  ? <AuthedImage load={signal => getOrgLogoBlob(detail.logo_url as string, signal)} cacheKey={`org-logo-${detail.id}-${detail.logo_url}`} alt="Organization logo" box={64} rounded="rounded-2xl" className="object-contain !border-0" />
                  : <ImageIcon className="w-6 h-6 text-ink-faint" />}
              </div>
              <div className="space-y-2">
                <div className="flex gap-2">
                  <label className={`fc-btn-secondary !py-1.5 !px-3 text-[11px] font-bold cursor-pointer ${logoBusy ? 'opacity-50 pointer-events-none' : ''}`}>
                    <Upload className="w-3.5 h-3.5" /> {detail?.logo_url ? 'Replace logo' : 'Upload logo'}
                    <input type="file" accept="image/png,image/jpeg" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) void logo(() => uploadOrgLogo(id, f), 'Logo updated.'); e.target.value = '' }} />
                  </label>
                  {detail?.logo_url && <button type="button" disabled={logoBusy} onClick={() => void logo(() => deleteOrgLogo(id), 'Logo removed.')} className="fc-btn-secondary !py-1.5 !px-3 text-[11px] font-bold !text-red-400 disabled:opacity-50 cursor-pointer">Remove</button>}
                </div>
                <p className="text-[10px] text-ink-faint">PNG or JPEG, up to 1 MB. Shown only to your organization.</p>
              </div>
            </div>
            <form onSubmit={save} className="space-y-4">
              <div className="space-y-1.5"><label htmlFor="org-brand-name" className={labelClass}>Brand name</label><input id="org-brand-name" className="fc-input" value={draft.brandName} onChange={e => setDraft(d => ({ ...d, brandName: e.target.value }))} maxLength={100} placeholder={detail?.name ?? ''} /></div>
              <div className="space-y-1.5">
                <label htmlFor="org-brand-accent" className={labelClass}>Accent colour</label>
                <div className="flex items-center gap-3">
                  <input aria-label="Pick a colour" type="color" value={/^#[0-9a-f]{6}$/i.test(draft.accent) ? draft.accent : '#f97316'} onChange={e => setDraft(d => ({ ...d, accent: e.target.value }))} className="w-10 h-10 rounded-lg border border-line bg-transparent cursor-pointer" />
                  <input id="org-brand-accent" className="fc-input !w-36 font-mono" value={draft.accent} onChange={e => setDraft(d => ({ ...d, accent: e.target.value }))} placeholder="#1a73e8" maxLength={7} />
                </div>
              </div>
              <button type="submit" disabled={saving} className="fc-btn-primary !py-2.5 !px-5 text-xs font-bold disabled:opacity-60"><Save className="w-4 h-4" /> {saving ? 'Saving…' : 'Save branding'}</button>
            </form>
          </div>
        </ChartCard>
      </div>

      <ChartCard title="Your data" subtitle="A copy of what this organization owns">
        <p className="text-xs text-ink-mute leading-relaxed mb-4">Downloads a file with the organization's records. It never includes a user's personal account data. The file expires after a day.</p>
        <button type="button" disabled={exporting} onClick={exportData} className="fc-btn-secondary !py-2.5 !px-5 text-xs font-bold disabled:opacity-60">
          {exporting ? <><Loader2 className="w-4 h-4 animate-spin" /> Preparing…</> : <><Download className="w-4 h-4" /> Export organization data</>}
        </button>
      </ChartCard>
    </OwnerFrame>
  )
}
