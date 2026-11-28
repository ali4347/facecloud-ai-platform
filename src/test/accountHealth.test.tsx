import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ApiError } from '../lib/api/client'
import type { AdminUser } from '../lib/api/adminUsers'

vi.mock('../lib/api/config', () => ({ API_URL: 'http://127.0.0.1:8000', USE_API: true }))
vi.mock('../lib/api/adminOrganizations', async importOriginal => ({ ...(await importOriginal<object>()), listAdminOrganizations: vi.fn(async () => []) }))
const listPage = vi.fn()
const reset = vi.fn()
const detail = vi.fn()
vi.mock('../lib/api/adminUsers', async importOriginal => ({
  ...(await importOriginal<object>()),
  listAdminUsersPage: (...a: unknown[]) => listPage(...a),
  sendAdminPasswordReset: (...a: unknown[]) => reset(...a),
  getAdminUserDetail: (...a: unknown[]) => detail(...a),
}))
const signIn = vi.fn()
vi.mock('../lib/api/auth', async importOriginal => ({ ...(await importOriginal<object>()), signInToPortal: (...a: unknown[]) => signIn(...a) }))

import UsersPage from '../pages/admin/Users'
import Moderators from '../pages/admin/Moderators'
import Login from '../pages/Login'
import ModeratorLogin from '../pages/moderator/ModeratorLogin'
import AdminLogin from '../pages/admin/AdminLogin'
import { UserDetailsDialog } from '../components/admin/UserDetailsDialog'
import { accountBadges, canResendSetupLink, hasHealthFields, membershipState, moderatorPortalNote, resendFailed, signInSummary } from '../lib/accountHealth'
import { signinHostNote } from '../lib/signinHost'

const base = (id: number, over: Partial<AdminUser> = {}): AdminUser => ({
  id, username: `mod${id}`, email: `mod${id}@example.com`, role: 'moderator', is_email_verified: true, is_suspended: false, suspension_reason: '',
  is_active: true, date_joined: '2026-11-01T10:00:00Z', last_login: null, uploads_count: 0, ...over,
})
const page = (rows: AdminUser[]) => ({ count: rows.length, next: null, previous: null, results: rows })
const at = (el: React.ReactNode) => render(<MemoryRouter>{el}</MemoryRouter>)
/** An admin-created moderator who has not chosen a password: active and verified, yet cannot sign in. */
const pendingMod = (over: Partial<AdminUser> = {}) => base(7, {
  password_setup_pending: true, login_ready: false, login_blockers: ['password_setup_pending'],
  moderator_memberships: [{ organization_id: 3, organization_name: 'Event Planners', status: 'active', organization_status: 'active' }],
  setup_email: { status: 'sent', at: '2026-11-28T09:00:00Z', kind: 'account_created' }, ...over,
})

beforeEach(() => { for (const f of [listPage, reset, detail, signIn]) f.mockReset() })

describe('account health helpers', () => {
  it('turns the single "Active" into distinct facts', () => {
    const labels = accountBadges(pendingMod()).map(b => b.label)
    expect(labels).toEqual(expect.arrayContaining(['Account Active', 'Email Verified', 'Password setup pending', 'Organization membership: Active']))
    expect(labels.some(l => /^Setup e-mail sent/.test(l))).toBe(true)
    expect(accountBadges(base(1, { is_suspended: true, is_email_verified: false })).map(b => b.label)).toEqual(expect.arrayContaining(['Account Suspended', 'Email Unverified']))
    expect(accountBadges(base(1, { is_active: false })).map(b => b.label)).toContain('Account Inactive')
  })
  it('reads the organization membership state from the real rows', () => {
    expect(membershipState([])?.label).toBe('Organization membership: None')
    expect(membershipState([{ organization_id: 1, organization_name: 'A', status: 'suspended', organization_status: 'active' }])?.label).toBe('Organization membership: Suspended')
    expect(membershipState([{ organization_id: 1, organization_name: 'A', status: 'active', organization_status: 'suspended' }])?.label).toBe('Organization membership: Suspended')
    expect(membershipState(undefined)).toBeNull()
  })
  it('says ready, or cannot sign in yet with the backend’s own reasons', () => {
    expect(signInSummary({ login_ready: true })?.text).toBe('Ready to sign in')
    expect(signInSummary({ login_ready: false, login_blockers: ['email_unverified', 'no_active_moderator_membership'] })?.text)
      .toBe('Cannot sign in yet: the e-mail address is not verified; there is no active moderator membership in an active organization')
    expect(signInSummary({ login_ready: false, login_blockers: ['brand_new_code'] })?.text).toBe('Cannot sign in yet: brand new code')
    expect(signInSummary({})).toBeNull()
  })
  it('offers a resend only when it is needed and the server would accept it', () => {
    expect(canResendSetupLink({ is_active: true, is_suspended: false, password_setup_pending: true, setup_email: { status: 'sent', at: null, kind: null } })).toBe(true)
    expect(canResendSetupLink({ is_active: true, is_suspended: false, setup_email: { status: 'failed', at: null, kind: null } })).toBe(true)
    expect(canResendSetupLink({ is_active: true, is_suspended: false, password_setup_pending: false, setup_email: { status: 'failed', at: null, kind: null } })).toBe(false)      // they chose a password since
    expect(canResendSetupLink({ is_active: true, is_suspended: false, password_setup_pending: false, setup_email: { status: 'sent', at: null, kind: null } })).toBe(false)
    expect(canResendSetupLink({ is_active: true, is_suspended: false, password_setup_pending: false, setup_email: { status: 'none', at: null, kind: null } })).toBe(false)      // chose their own password
    expect(canResendSetupLink({ is_active: true, is_suspended: true, password_setup_pending: true })).toBe(false)
    expect(canResendSetupLink({ is_active: true, is_suspended: false })).toBe(false)           // an older backend
  })
  it('says the moderator portal refuses only when the backend says moderator_portal_ready === false', () => {
    const suspended = [{ organization_id: 1, organization_name: 'A', status: 'suspended', organization_status: 'active' }]
    expect(moderatorPortalNote({ moderator_portal_ready: false })).toMatch(/Moderator sign-in is refused/)
    expect(moderatorPortalNote({ moderator_portal_ready: true })).toBeNull()
    expect(moderatorPortalNote({ moderator_portal_ready: null })).toBeNull()                // moderates nothing
    expect(moderatorPortalNote({})).toBeNull()                                              // older backend: nothing guessed from the memberships
    expect(moderatorPortalNote({ login_ready: true, moderator_memberships: suspended } as never)).toBeNull()
    expect(hasHealthFields({ moderator_portal_ready: false } as never)).toBe(true)
  })
  it('detects an older backend and words a failed e-mail', () => {
    expect(hasHealthFields(base(1))).toBe(false); expect(hasHealthFields(pendingMod())).toBe(true)
    expect(resendFailed(new ApiError(502, 'x', { detail: 'x', code: 'email_failed' }))).toMatch(/could not be sent/)
  })
})

describe('admin Users: distinct badges, sign-in summary, Resend setup link', () => {
  it('shows the facts, "Cannot sign in yet", and resends the setup link; the answer never shows a link', async () => {
    listPage.mockResolvedValue(page([pendingMod(), base(8, { role: 'user', login_ready: true, login_blockers: [], password_setup_pending: false, setup_email: { status: 'none', at: null, kind: null } })]))
    reset.mockResolvedValue({ detail: 'sent', email: 'mod7@example.com', email_status: 'sent' })
    at(<UsersPage />)
    const row = (await screen.findByText('mod7@example.com', {}, { timeout: 4000 })).closest('tr') as HTMLElement
    expect(within(row).getByText('Account Active')).toBeTruthy(); expect(within(row).getByText('Password setup pending')).toBeTruthy()
    expect(within(row).getByTestId('signin-summary').textContent).toMatch(/^Cannot sign in yet: the person has not chosen a password yet/)
    fireEvent.click(within(row).getByRole('button', { name: 'Resend setup link' }))
    // the list is re-read after a send, so the sentence lives in the page notice (it would vanish with the row)
    await waitFor(() => expect(screen.getAllByRole('status').some(el => /A setup link was sent to mod7@example.com/.test(el.textContent ?? ''))).toBe(true), { timeout: 4000 })
    expect(reset).toHaveBeenCalledWith(7)
    expect(document.body.textContent).not.toMatch(/https?:\/\/\S*(token|invitations|reset)/i)
    const ready = (await screen.findByText('mod8@example.com')).closest('tr') as HTMLElement
    expect(within(ready).getByTestId('signin-summary').textContent).toBe('Ready to sign in')
    expect(within(ready).queryByRole('button', { name: 'Resend setup link' })).toBeNull()
  })
  it('shows a failed resend (502 email_failed) as an error and keeps the button', async () => {
    listPage.mockResolvedValue(page([pendingMod()]))
    reset.mockRejectedValue(new ApiError(502, 'The e-mail could not be sent.', { detail: 'The e-mail could not be sent.', code: 'email_failed' }))
    at(<UsersPage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Resend setup link' }))
    expect((await screen.findByTestId('resend-result-7')).textContent).toMatch(/could not be sent: the mail server did not accept it/)
    expect(screen.getByRole('button', { name: 'Resend setup link' })).toBeTruthy()
  })
  it('an older backend (none of the new fields) keeps the single badge and shows nothing new', async () => {
    listPage.mockResolvedValue(page([base(5)]))
    at(<UsersPage />)
    await screen.findByText('mod5@example.com')
    expect(screen.getByText('Active')).toBeTruthy()
    expect(screen.queryByTestId('account-badges')).toBeNull(); expect(screen.queryByTestId('signin-summary')).toBeNull(); expect(screen.queryByRole('button', { name: 'Resend setup link' })).toBeNull()
  })
})

describe('admin Moderators and the details dialog', () => {
  it('lists the moderator with membership and setup e-mail badges and a Resend button', async () => {
    listPage.mockResolvedValue(page([pendingMod({ setup_email: { status: 'failed', at: '2026-11-28T09:00:00Z', kind: 'account_created' } })]))
    at(<Moderators />)
    const row = (await screen.findByText('mod7@example.com')).closest('tr') as HTMLElement
    expect(within(row).getByText('Organization membership: Active')).toBeTruthy()
    expect(within(row).getByText(/Setup e-mail failed/)).toBeTruthy()
    expect(within(row).getByRole('button', { name: 'Resend setup link' })).toBeTruthy()
    detail.mockResolvedValue(pendingMod())
    fireEvent.click(within(row).getByRole('button', { name: 'Details' }))
    expect(await screen.findByTestId('detail-health')).toBeTruthy()
  })
  it('the details dialog always lets the administrator send a fresh link to an active account', async () => {
    detail.mockResolvedValue(base(9, { login_ready: true, login_blockers: [], password_setup_pending: false, setup_email: { status: 'sent', at: null, kind: 'password_reset' }, moderator_memberships: [] }))
    reset.mockResolvedValue({ detail: 'ok', email: 'mod9@example.com', email_status: 'sent' })
    at(<UserDetailsDialog userId={9} name="mod9" onClose={() => {}} />)
    expect(await screen.findByTestId('detail-health')).toBeTruthy()
    expect(screen.getByText('Organization membership: None')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Resend setup link' }))
    await waitFor(() => expect(reset).toHaveBeenCalledWith(9))
    expect(await screen.findByText(/A setup link was sent to mod9@example.com/)).toBeTruthy()
  })
  it('the Users row adds the moderator-portal line from moderator_portal_ready', async () => {
    listPage.mockResolvedValue(page([base(21, { role: 'user', login_ready: true, login_blockers: [], password_setup_pending: false, moderator_portal_ready: false,
      moderator_memberships: [{ organization_id: 3, organization_name: 'Event Planners', status: 'suspended', organization_status: 'active' }] }),
      base(22, { login_ready: true, login_blockers: [], moderator_portal_ready: true })]))
    at(<UsersPage />)
    const row = (await screen.findByText('mod21@example.com', {}, { timeout: 4000 })).closest('tr') as HTMLElement
    expect(within(row).getByTestId('signin-summary').textContent).toBe('Ready to sign in')
    expect(within(row).getByTestId('moderator-portal-note').textContent).toMatch(/Moderator sign-in is refused/)
    const ok = (await screen.findByText('mod22@example.com')).closest('tr') as HTMLElement
    expect(within(ok).queryByTestId('moderator-portal-note')).toBeNull()
  })
  it('the details dialog of an older backend shows no health block', async () => {
    detail.mockResolvedValue(base(9))
    at(<UserDetailsDialog userId={9} name="mod9" onClose={() => {}} />)
    await screen.findByText('mod9@example.com')
    expect(screen.queryByTestId('detail-health')).toBeNull()
  })
})

describe('sign-in screens: which server am I talking to', () => {
  it('names the API host on a non-production host and never in place of the error', () => {
    expect(signinHostNote('http://127.0.0.1:8000', true, 'localhost')).toBe('Signing in against 127.0.0.1:8000. An account created on another server (for example the live site) does not exist here.')
    expect(signinHostNote('https://api.facecloudai.com', true, 'localhost')).toMatch(/Signing in against api.facecloudai.com/)          // a local page, the live API: still named
    expect(signinHostNote('http://127.0.0.1:8000', true, 'www.facecloudai.com')).toMatch(/127.0.0.1:8000/)                                 // the live page, a local API
    expect(signinHostNote('https://api.facecloudai.com', true, 'www.facecloudai.com')).toBeNull()
    expect(signinHostNote('', false, 'localhost')).toBeNull(); expect(signinHostNote('not a url', true, 'localhost')).toBeNull()
  })
  for (const [name, el] of [['user', <Login />], ['moderator', <ModeratorLogin />], ['admin', <AdminLogin />]] as const) {
    it(`the ${name} sign-in keeps the generic message and adds the host line under it`, async () => {
      signIn.mockRejectedValue(new ApiError(400, 'Invalid username/email or password.', { detail: 'Invalid username/email or password.' }))
      at(el)
      fireEvent.change(document.getElementById('signin-email') as HTMLInputElement, { target: { value: 'someone@example.com' } })
      fireEvent.change(document.getElementById('signin-password') as HTMLInputElement, { target: { value: 'whatever-123' } })
      fireEvent.submit((document.getElementById('signin-email') as HTMLInputElement).closest('form') as HTMLFormElement)
      expect(await screen.findByText(/Invalid username\/email or password\./)).toBeTruthy()
      expect((await screen.findByTestId('signin-host-note')).textContent).toBe('Signing in against 127.0.0.1:8000. An account created on another server (for example the live site) does not exist here.')
    })
  }
  it('does not say "account on another server" when the refusal proves the account exists here', async () => {
    signIn.mockRejectedValue(new ApiError(403, 'This account does not have moderator access.', { detail: 'This account does not have moderator access.' }))
    at(<ModeratorLogin />)
    fireEvent.change(document.getElementById('signin-email') as HTMLInputElement, { target: { value: 'pat@example.test' } })
    fireEvent.change(document.getElementById('signin-password') as HTMLInputElement, { target: { value: 'whatever-123' } })
    fireEvent.submit((document.getElementById('signin-email') as HTMLInputElement).closest('form') as HTMLFormElement)
    expect(await screen.findByText(/does not have moderator access/)).toBeTruthy()
    expect(screen.queryByTestId('signin-host-note')).toBeNull()
  })

  it('shows no host line before any error', () => {
    at(<Login />)
    expect(screen.queryByTestId('signin-host-note')).toBeNull()
  })
})
