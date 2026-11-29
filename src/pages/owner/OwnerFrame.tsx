import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader'
import { displayName } from '../../lib/api/organizations'
import { useOwnerPanel } from '../../lib/ownerPanel'

/** Title, organization switcher, messages and the suspended notice that every page of the Owner Panel shares. */
export function OwnerFrame({ title, subtitle, children, needsActive = true }: { title: string; subtitle: string; children: ReactNode; needsActive?: boolean }) {
  const { owned, org, detail, toast, error, suspended, chooseOrganization } = useOwnerPanel()
  return (
    <div className="space-y-6 page-enter relative">
      {toast && (
        <div role="status" className={`fixed top-6 right-6 z-50 p-4 rounded-3xl border text-xs font-bold flex items-center gap-2 backdrop-blur-md ${
          toast.bad ? 'bg-[#EF4444]/10 border-[#EF4444]/25 text-[#F87171]' : 'bg-[#10B981]/10 border-[#10B981]/20 text-[#10B981]'}`}>
          {toast.bad ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}<span>{toast.text}</span>
        </div>
      )}
      <PageHeader title={title} subtitle={`${displayName(detail ?? org)} · ${subtitle}`}
        action={owned.length > 1 ? (
          <select aria-label="Organization" value={org.id} onChange={e => chooseOrganization(Number(e.target.value))} className="fc-input !w-auto text-ink">
            {owned.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        ) : undefined} />
      {error && <p role="alert" className="p-3 rounded-2xl text-xs bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#F87171]">{error}</p>}
      {suspended && (
        <div role="alert" className="p-4 rounded-2xl text-sm bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-ink-soft flex gap-3">
          <AlertTriangle className="w-5 h-5 text-[#F59E0B] flex-shrink-0" />
          <div><p className="font-semibold text-ink">This organization is suspended.</p><p className="text-xs mt-1">The FaceCloud administrator has paused it. Nothing is deleted, but nobody can use it or upload to it until it is reactivated. Contact the administrator to find out why.</p></div>
        </div>
      )}
      {(!suspended || !needsActive) && children}
    </div>
  )
}
