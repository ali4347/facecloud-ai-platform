import { useMemo, useState } from 'react'
import { AlertTriangle, ChevronLeft, ChevronRight, Loader2, RefreshCw, ShieldCheck, UserPlus } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader'
import { DataTable } from '../../components/ui/DataTable'
import { StatusBadge } from '../../components/ui/StatusBadge'
import { SearchInput } from '../../components/ui/SearchInput'
import { GradientButton } from '../../components/ui/GradientButton'
import { EmptyState } from '../../components/ui/EmptyState'
import { ConfirmDialog } from '../../components/ui/ConfirmDialog'
import { NewAccountForm, CreatedAccountNotice } from '../../components/admin/NewAccountForm'
import type { NewAccount } from '../../components/admin/NewAccountForm'
import { createAdminUser, setAdminUserSuspended } from '../../lib/api/adminUsers'
import { UserDetailsDialog } from '../../components/admin/UserDetailsDialog'
import { AccountBadges, ResendSetupLink, SignInLine } from '../../components/admin/AccountHealth'
import { teamsOf, useAdminOrganizations } from '../../lib/useAdminOrganizations'
import { USE_API } from '../../lib/api/config'
import { USERS_PAGE_SIZE, useAdminUserList, type AccountRow } from '../../lib/useAdminUserList'
import { formatDate } from '../../lib/utils'

export default function Moderators() {
  const [search, setSearch] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [justCreated, setJustCreated] = useState<NewAccount | null>(null)
  const [addedInDemo, setAddedInDemo] = useState<AccountRow[]>([])
  const [demoSuspended, setDemoSuspended] = useState<Record<string, boolean>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [okNotice, setOkNotice] = useState<string | null>(null)
  const [toSuspend, setToSuspend] = useState<AccountRow | null>(null)
  const [reason, setReason] = useState('')
  const [suspendError, setSuspendError] = useState<string | null>(null)
  const [detailsFor, setDetailsFor] = useState<AccountRow | null>(null)

  const [page, setPage] = useState(1)
  const orgs = useAdminOrganizations()
  const { data, loading, error, isDemo, reload } = useAdminUserList(search, page, 'moderator')

  const moderators = useMemo(
    () => [...(page === 1 && !search.trim() ? addedInDemo : []), ...(data?.rows ?? [])]
      .map(m => ({ ...m, suspended: m.id in demoSuspended ? demoSuspended[m.id] : m.suspended })),
    [data, addedInDemo, demoSuspended, page, search],
  )

  const total = (data?.count ?? 0) + addedInDemo.length
  const lastPage = Math.max(1, Math.ceil((data?.count ?? 0) / USERS_PAGE_SIZE))

  /* Live: the backend creates the account and the list is read again. Demo: kept for the session only. */
  const handleCreate = async (account: NewAccount) => {
    if (USE_API) {
      await createAdminUser({ username: account.username, email: account.email, ...(account.password ? { password: account.password } : {}), role: 'moderator', ...(account.organizationId !== undefined ? { organization_id: account.organizationId } : {}), ...(account.reason ? { reason: account.reason } : {}) })
      reload()
    } else {
      setAddedInDemo(rows => [{
        id: `demo-${Date.now()}`, name: account.username, email: account.email, role: 'moderator', uploads: null, lastLogin: null,
        suspended: false, joinedAt: new Date().toISOString(),
      }, ...rows])
    }
    setJustCreated(account)
    setFormOpen(false)
  }

  /* The same call as on the Users screen. Live: the server signs the moderator out everywhere and the list is read again. Demo: kept for the session only. */
  const changeSuspended = async (moderator: AccountRow, suspend: boolean) => {
    setNotice(null); setSuspendError(null)
    if (isDemo || moderator.id.startsWith('demo-')) {
      setDemoSuspended(map => ({ ...map, [moderator.id]: suspend }))
      setToSuspend(null)
      return
    }
    setBusyId(moderator.id)
    try {
      await setAdminUserSuspended(Number(moderator.id), suspend, reason.trim())
      setToSuspend(null)
      reload()
    } catch (caught) {
      const text = caught instanceof Error ? caught.message : 'Could not change the account.'
      if (suspend) setSuspendError(text); else setNotice(text)
    } finally {
      setBusyId(null)
    }
  }

  /* Suspending signs the moderator out, so it asks first; activating does not. */
  const toggleSuspended = (moderator: AccountRow) => {
    if (moderator.suspended) { void changeSuspended(moderator, false); return }
    setSuspendError(null)
    setReason('')
    setToSuspend(moderator)
  }

  return (
    <div className="space-y-6 page-enter">
      <PageHeader
        title="Moderators"
        subtitle={loading ? 'Loading…' : `${total} moderator${total === 1 ? '' : 's'}`}
        action={
          <GradientButton leftIcon={<UserPlus className="w-4 h-4" />} onClick={() => { setJustCreated(null); setFormOpen(true) }}>
            Create moderator
          </GradientButton>
        }
      />

      {isDemo && (
        <div className="p-3 rounded-2xl text-xs flex items-center gap-2 bg-surface-mute border border-line text-ink-soft">
          <AlertTriangle className="w-4 h-4 text-[#F59E0B] flex-shrink-0" />
          Showing demo data, and nothing created here is saved. Set <code className="fc-kbd">VITE_USE_API=true</code> to see the real moderators.
        </div>
      )}

      {notice && (
        <div role="alert" className="p-3 rounded-2xl text-xs bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#F87171]">
          {notice}
        </div>
      )}

      {okNotice && (
        <div role="status" className="p-3 rounded-2xl text-xs bg-[#10B981]/10 border border-[#10B981]/25 text-[#10B981]">{okNotice}</div>
      )}

      {justCreated && <CreatedAccountNotice account={justCreated} demo={!USE_API} onDismiss={() => setJustCreated(null)} />}

      {formOpen && (
        <NewAccountForm
          title="New moderator"
          subtitle="Creates a sign-in for a moderator, who reaches the moderator panel by its direct link"
          roles={['moderator']}
          organizations={teamsOf(orgs.data)}
            organizationsError={orgs.error}
            onRetryOrganizations={orgs.reload}
          onCreate={handleCreate}
          onCancel={() => setFormOpen(false)}
        />
      )}

      <div className="flex items-center gap-3">
        <SearchInput placeholder="Search moderators…" value={search} onChange={e => { setSearch(e.target.value); setPage(1) }} className="w-72" />
      </div>

      <div className="fc-card overflow-hidden">
        {loading && (
          <div className="text-center py-16 text-ink-faint">
            <Loader2 className="w-6 h-6 mx-auto mb-3 animate-spin" />
            <p className="text-xs font-semibold">Loading moderators...</p>
          </div>
        )}

        {!loading && error && (
          <div className="text-center py-16">
            <AlertTriangle className="w-7 h-7 mx-auto mb-3 text-[#EF4444]" />
            <p className="text-xs font-semibold text-ink">{error}</p>
            <button type="button" onClick={reload}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-[#FB923C] hover:underline cursor-pointer">
              <RefreshCw className="w-3.5 h-3.5" />Try again
            </button>
          </div>
        )}

        {!loading && !error && moderators.length === 0 && (
          <EmptyState
            icon={ShieldCheck}
            title={search ? 'No moderator matches that search' : 'No moderators yet'}
            description={search ? 'Try a different name or email.' : 'Create the first moderator with the button above.'}
          />
        )}

        {!loading && !error && moderators.length > 0 && (
          <DataTable
            data={moderators as unknown as Record<string, unknown>[]}
            getKey={row => String(row.id)}
            columns={[
              { key: 'name', label: 'Moderator', render: row => (
                <div>
                  <p className="text-sm font-semibold text-ink">{String(row.name)}</p>
                  <p className="text-xs text-ink-mute">{String(row.email)}</p>
                </div>
              )},
              { key: 'suspended', label: 'Status', render: row => (
                <div className="max-w-[300px]">
                  {(row as unknown as AccountRow).health ? (
                    <>
                      <AccountBadges health={(row as unknown as AccountRow).health!} />
                      <SignInLine health={(row as unknown as AccountRow).health!} />
                      {USE_API && <ResendSetupLink userId={Number(row.id)} email={String(row.email)} health={(row as unknown as AccountRow).health!} onDone={message => { setOkNotice(message); reload() }} />}
                    </>
                  ) : <StatusBadge status={row.suspended ? 'error' : 'success'} label={row.suspended ? 'Suspended' : 'Active'} />}
                  {Boolean(row.suspended) && Boolean(row.suspensionReason) && (
                    <p className="text-[11px] text-ink-faint mt-1 max-w-[220px] truncate" title={String(row.suspensionReason)}>{String(row.suspensionReason)}</p>
                  )}
                </div>
              )},
              // The backend stamps last_login on every successful sign-in; null means the account never signed in.
              { key: 'lastLogin', label: 'Last sign-in', render: row => (
                <span className="text-sm text-ink-mute">{row.lastLogin ? formatDate(String(row.lastLogin)) : 'Never'}</span>
              )},
              { key: 'joinedAt', label: 'Created', render: row => (
                <span className="text-sm text-ink-mute">{formatDate(String(row.joinedAt))}</span>
              )},
              { key: 'actions', label: 'Actions', render: row => (
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {USE_API && !String(row.id).startsWith('demo-') && (
                    <button type="button" onClick={() => setDetailsFor(row as unknown as AccountRow)} className="text-xs font-medium text-ink-soft hover:underline cursor-pointer">Details</button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === row.id}
                    onClick={() => toggleSuspended(row as unknown as AccountRow)}
                    className={`text-xs font-medium hover:underline cursor-pointer disabled:opacity-50 ${row.suspended ? 'text-[#10B981]' : 'text-[#EF4444]'}`}
                  >
                    {busyId === row.id ? 'Saving…' : row.suspended ? 'Activate' : 'Suspend'}
                  </button>
                </div>
              )},
            ]}
          />
        )}
      </div>

      {!error && data && data.count > USERS_PAGE_SIZE && (
        <div className="flex items-center justify-between text-xs text-ink-mute">
          <span>Page {page} of {lastPage}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={page <= 1} onClick={() => setPage(p => p - 1)}
              className="px-3 py-1.5 rounded-xl border border-line bg-surface disabled:opacity-40 cursor-pointer disabled:cursor-default flex items-center gap-1"><ChevronLeft className="w-3.5 h-3.5" />Previous</button>
            <button type="button" disabled={page >= lastPage} onClick={() => setPage(p => p + 1)}
              className="px-3 py-1.5 rounded-xl border border-line bg-surface disabled:opacity-40 cursor-pointer disabled:cursor-default flex items-center gap-1">Next<ChevronRight className="w-3.5 h-3.5" /></button>
          </div>
        </div>
      )}

      {detailsFor && <UserDetailsDialog userId={Number(detailsFor.id)} name={detailsFor.name} onClose={() => setDetailsFor(null)} />}

      {toSuspend && (
        <ConfirmDialog title={`Suspend ${toSuspend.name}?`} confirmLabel="Suspend" busyLabel="Suspending…" danger busy={busyId === toSuspend.id} error={suspendError}
          onConfirm={() => void changeSuspended(toSuspend, true)} onCancel={() => setToSuspend(null)}>
          <p>{toSuspend.name} is signed out on every device and cannot open the moderator panel until you activate the account again. Nothing is deleted.</p>
          <label className="block">
            <span className="text-xs font-semibold text-ink">Reason (optional, kept with the account)</span>
            <textarea className="fc-input mt-1 w-full text-xs" rows={2} maxLength={300} value={reason} onChange={e => setReason(e.target.value)} />
          </label>
        </ConfirmDialog>
      )}
    </div>
  )
}
