import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { AdminOrganization } from '../lib/api/adminOrganizations'
import type { AdminUser } from '../lib/api/adminUsers'
import type { MyOrganization as MyOrgRow, OrgInvitation, OrganizationDetail as OrgDetail } from '../lib/api/organizations'
import type { DownloadRequestSummary } from '../lib/api/downloads'

vi.mock('../lib/api/config', () => ({ API_URL: 'http://api.test', USE_API: true }))
const getOrganization = vi.fn()
const listInvites = vi.fn()
const invite = vi.fn()
const resend = vi.fn()
const orgs = vi.fn()
vi.mock('../lib/api/organizations', async importOriginal => ({
  ...(await importOriginal<object>()),
  getOrganization: (...a: unknown[]) => getOrganization(...a),
  listOrgMembers: async () => [],
  listOrgInvitations: (...a: unknown[]) => listInvites(...a),
  inviteOrgMember: (...a: unknown[]) => invite(...a),
  resendOrgInvitation: (...a: unknown[]) => resend(...a),
  listOrganizations: (...a: unknown[]) => orgs(...a),
  listModeratorTeams: async () => ((await orgs()) as MyOrgRow[]).filter(o => !o.is_personal && o.status === 'active' && o.membership?.status === 'active' && (o.membership.role === 'moderator' || o.membership.role === 'owner')),
}))
const downloads = vi.fn()
vi.mock('../lib/api/moderatorConsole', async importOriginal => ({
  ...(await importOriginal<object>()),
  listOrgAuditPage: async () => ({ results: [], next: null }),
  listOrgDownloadRequests: (...a: unknown[]) => downloads(...a),
}))
vi.mock('../lib/api/leave', async importOriginal => ({ ...(await importOriginal<object>()), listLeaveRequests: async () => [] }))
vi.mock('../lib/useOwnedOrganizations', () => ({
  useOwnedOrganizations: () => ({ owned: [{ id: 7, name: 'Event Planners', slug: 'event-planners', plan: 'team', status: 'active' }], loading: false }),
}))
const getAdminOrg = vi.fn()
const listUsers = vi.fn()
vi.mock('../lib/api/adminOrganizations', async importOriginal => ({ ...(await importOriginal<object>()), getAdminOrganization: (...a: unknown[]) => getAdminOrg(...a), getOwnerInvitation: async () => null }))
vi.mock('../lib/api/adminUsers', async importOriginal => ({ ...(await importOriginal<object>()), listAdminUsersPage: (...a: unknown[]) => listUsers(...a), sendAdminPasswordReset: async () => ({ email: 'm@example.com', email_status: 'sent' }) }))
vi.mock('../lib/personCache', () => {
  const caches = new Set<{ clear: () => void }>()
  return { personCache: <T,>() => { let v: T | undefined; const c = { get: () => v, set: (n: T) => { v = n }, clear: () => { v = undefined } }; caches.add(c); return c }, forgetPersonCaches: () => caches.forEach(c => c.clear()) }
})

import { OrganizationSectionBar, OWNER_SECTIONS, MODERATOR_SECTIONS } from '../components/organization/OrganizationSectionBar'
import { OwnerDownloadRequests } from '../components/organization/OwnerDownloadRequests'
import MyOrganization from '../pages/user/MyOrganization'
import { LiveMemberManagement } from '../pages/moderator/MemberManagementLive'
import OrganizationDetail from '../pages/admin/OrganizationDetail'
import { forgetPersonCaches } from '../lib/personCache'

const detail = (over: Partial<OrgDetail> = {}): OrgDetail => ({
  id: 7, name: 'Event Planners', slug: 'event-planners', plan: 'team', status: 'active', is_personal: false, member_count: 3, moderator_count: 1, moderator_data_scope: 'own_members',
  created_at: '2026-11-27T10:00:00Z', updated_at: '2026-11-27T10:00:00Z', usage: { moderators: 1, members: 2, users: 3 }, limits: { moderators: 5, members: 100, users: 25 }, ...over,
} as OrgDetail)
const inv = (over: Partial<OrgInvitation> = {}): OrgInvitation => ({
  id: 4, organization: 7, email: 'newbie@example.com', role: 'moderator', status: 'pending', invited_by: null, expires_at: '2026-12-05T10:00:00Z', accepted_at: null, created_at: '2026-11-28T10:00:00Z', ...over,
})
const request = (over: Partial<DownloadRequestSummary> = {}): DownloadRequestSummary => ({
  id: 1, organization: 7, organization_name: 'Event Planners', requester: { id: 5, username: 'mia', email: 'mia@example.com' }, status: 'pending', requester_message: '', version: 1,
  counts: { total: 3, pending: 3, approved: 0, denied: 0 }, created_at: '2026-11-28T09:00:00Z', updated_at: '2026-11-28T09:00:00Z', decided_at: null, ...over,
})
const adminOrg = (over: Partial<AdminOrganization> = {}): AdminOrganization => ({
  id: 7, name: 'Event Planners', slug: 'event-planners', status: 'active', plan: 'team', is_personal: false, created_at: '2026-11-27T10:00:00Z', updated_at: '2026-11-27T10:00:00Z',
  owner: { id: 3, username: 'boss' }, member_count: 4, moderator_count: 1, moderator_data_scope: 'own_members', download_approval_required: true, download_grant_hours: null,
  usage: { moderators: 1, members: 2, users: 4 }, limits: { moderators: 5, members: 100, users: 25 }, ...over,
})
const moderator = (id: number, over: Partial<AdminUser> = {}): AdminUser => ({
  id, username: `mod${id}`, email: `mod${id}@example.com`, role: 'moderator', is_email_verified: true, is_suspended: false, suspension_reason: '', is_active: true, date_joined: '2026-11-01T10:00:00Z',
  password_setup_pending: false, login_ready: true, login_blockers: [], setup_email: { status: 'none', at: null, kind: null },
  moderator_memberships: [{ organization_id: 7, organization_name: 'Event Planners', status: 'active', organization_status: 'active' }], ...over,
})
const at = (el: React.ReactNode, path = '/') => render(<MemoryRouter initialEntries={[path]}>{el}</MemoryRouter>)

beforeEach(() => { for (const f of [getOrganization, listInvites, invite, resend, orgs, downloads, getAdminOrg, listUsers]) f.mockReset(); forgetPersonCaches() })

describe('Organization panel navigation', () => {
  it('lists the owner’s sections as anchors on the one page, with the plan and seats', () => {
    at(<OrganizationSectionBar role="owner" organizationId={7} name="Event Planners" plan="team" usage={{ moderators: 1, members: 2, users: 3 }} limits={{ moderators: 5, members: 100, users: 25 }} />)
    const bar = screen.getByTestId('org-section-bar')
    expect(within(bar).getByTestId('org-bar-seats').textContent).toBe('3 / 25 users · 22 left')
    expect(within(bar).getByTestId('org-bar-plan').textContent).toBe('team plan')
    for (const link of OWNER_SECTIONS.filter(l => l.to.startsWith('#'))) expect(within(bar).getByTestId(`org-link-${link.key}`).getAttribute('href')).toBe(link.to)
    expect(within(bar).getByTestId('org-link-notifications').getAttribute('href')).toBe('/dashboard/notifications')
    expect(within(bar).queryByTestId('org-link-quality')).toBeNull()           // image review is the moderator’s: no dead link for the owner
  })
  it('gives the moderator the portal pages and reads the plan and seats itself', async () => {
    getOrganization.mockResolvedValue(detail({ plan: 'free', usage: { moderators: 1, members: 3, users: 5 }, limits: { moderators: 1, members: 10, users: 5 } }))
    at(<OrganizationSectionBar role="moderator" organizationId={7} name="Event Planners" />, '/moderator/queue')
    expect((await screen.findByTestId('org-bar-seats')).textContent).toBe('5 / 5 users · full')
    const hrefs = MODERATOR_SECTIONS.map(l => screen.getByTestId(`org-link-${l.key}`).getAttribute('href'))
    expect(hrefs).toEqual(['/moderator', '/moderator/members', '/moderator/batches', '/moderator/queue', '/moderator/download-requests', '/moderator/leave-requests', '/moderator/notifications', '/moderator/audit'])
    expect(getOrganization).toHaveBeenCalledWith(7)
  })
  it('keeps navigating when the figures cannot be loaded', async () => {
    getOrganization.mockRejectedValue(new Error('boom'))
    at(<OrganizationSectionBar role="moderator" organizationId={7} name="Event Planners" />)
    await waitFor(() => expect(getOrganization).toHaveBeenCalled())
    expect(screen.getByTestId('org-link-users')).toBeTruthy(); expect(screen.queryByTestId('org-bar-seats')).toBeNull()
  })
})

describe('owner: read-only download requests', () => {
  it('lists the requests with their counts and has no decision buttons', async () => {
    downloads.mockResolvedValue([request(), request({ id: 2, status: 'approved', counts: { total: 2, pending: 0, approved: 2, denied: 0 } })])
    at(<OwnerDownloadRequests organizationId={7} approvalRequired />)
    expect(await screen.findByTestId('owner-download-row-1')).toBeTruthy(); expect(screen.getByTestId('owner-download-row-2')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
  })
  it('stays hidden for an organization without approval and with nothing requested', async () => {
    downloads.mockResolvedValue([])
    const { container } = at(<OwnerDownloadRequests organizationId={7} approvalRequired={false} />)
    await waitFor(() => expect(downloads).toHaveBeenCalled())
    await waitFor(() => expect(container.querySelector('[data-testid=owner-download-requests]')).toBeNull())
  })
})

describe('invitation e-mail failure: "E-mail not sent — Resend"', () => {
  it('owner: a failed send is reported honestly, and the Waiting list offers Resend', async () => {
    getOrganization.mockResolvedValue(detail()); listInvites.mockResolvedValue([inv({ email_status: 'failed', email_failure_reason: 'smtp down' })])
    invite.mockResolvedValue(inv({ id: 9, email: 'second@example.com', email_status: 'failed' })); resend.mockResolvedValue(inv({ email_status: 'sent' }))
    downloads.mockResolvedValue([])
    at(<MyOrganization />)
    const failed = await screen.findByTestId('mail-failed-4')
    expect(failed.textContent).toMatch(/E-mail not sent/)
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'second@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /Send invitation/ }))
    expect(await screen.findByText(/saved, but the e-mail could not be sent/)).toBeTruthy()
    fireEvent.click(within(failed).getByRole('button', { name: 'Resend' }))
    await waitFor(() => expect(resend).toHaveBeenCalledWith(7, 4))
    expect(await screen.findByText(/Invitation sent again to newbie@example.com/)).toBeTruthy()
  })
  it('owner: a sent invitation says sent; an older backend (no field) shows no warning', async () => {
    getOrganization.mockResolvedValue(detail()); listInvites.mockResolvedValue([inv()]); downloads.mockResolvedValue([])
    invite.mockResolvedValue(inv({ id: 9, email: 'ok@example.com', email_status: 'sent' }))
    at(<MyOrganization />)
    await screen.findByText('newbie@example.com')
    expect(screen.queryByTestId('mail-failed-4')).toBeNull()
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'ok@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /Send invitation/ }))
    expect(await screen.findByText('Invitation sent to ok@example.com.')).toBeTruthy()
  })
  it('moderator: the pending row says not sent and resends', async () => {
    orgs.mockResolvedValue([{ id: 7, name: 'Event Planners', slug: 'e', status: 'active', plan: 'team', is_personal: false, created_at: '', updated_at: '', membership: { id: 2, role: 'moderator', status: 'active' }, capabilities: {} }])
    listInvites.mockResolvedValue([inv({ role: 'member', email_status: 'failed' })]); resend.mockResolvedValue(inv({ role: 'member', email_status: 'sent' }))
    at(<LiveMemberManagement />)
    const note = await screen.findByTestId('mail-failed-4')
    fireEvent.click(within(note).getByRole('button', { name: 'Resend' }))
    await waitFor(() => expect(resend).toHaveBeenCalledWith(7, 4))
  })
})

describe('admin: Manage organization (read-only)', () => {
  const renderManage = () => at(<Routes><Route path="/admin/organizations/:id" element={<OrganizationDetail />} /></Routes>, '/admin/organizations/7')
  it('shows the owner, capacity, people, settings and the organization’s moderators with whether they can sign in', async () => {
    getAdminOrg.mockResolvedValue(adminOrg())
    listUsers.mockResolvedValue({ count: 3, next: null, previous: null, results: [
      moderator(11), moderator(12, { login_ready: false, login_blockers: ['password_setup_pending'], password_setup_pending: true }),
      moderator(13, { moderator_memberships: [{ organization_id: 99, organization_name: 'Other', status: 'active', organization_status: 'active' }] }),
    ] })
    renderManage()
    expect((await screen.findByTestId('org-detail-owner')).textContent).toMatch(/boss/)
    expect(screen.getByTestId('org-detail-seats').textContent).toBe('4 / 25 users · 21 left')
    expect(screen.getByTestId('org-detail-people').textContent).toMatch(/4 in the organization/)
    expect(screen.getByText(/Required: a moderator approves each download/)).toBeTruthy()
    expect(await screen.findByTestId('org-detail-mod-11')).toBeTruthy(); expect(screen.getByTestId('org-detail-mod-12')).toBeTruthy()
    expect(listUsers.mock.calls[0][0]).not.toHaveProperty('role')                 // an invited moderator keeps the account role "user"
    expect(screen.queryByTestId('org-detail-mod-13')).toBeNull()                  // another organization’s moderator
    expect(within(screen.getByTestId('org-detail-mod-12')).getByTestId('signin-summary').textContent).toMatch(/Cannot sign in yet/)
    expect(within(screen.getByTestId('org-detail-mod-11')).getByTestId('signin-summary').textContent).toBe('Ready to sign in')
    expect(screen.getByText(/Personal workspaces and personal photos are never shown here/)).toBeTruthy()
  })
  it('names the invited owner of an organization that is still waiting', async () => {
    getAdminOrg.mockResolvedValue(adminOrg({ status: 'pending_owner', owner: null, owner_invitation: { id: 1, email: 'future@example.com', status: 'pending', expires_at: '2026-12-05T10:00:00Z', created_at: '2026-11-28T10:00:00Z', accepted_at: null, email_status: 'sent', email_sent_at: null, email_failure_reason: '', can_resend: true, accepted_by: null } }))
    listUsers.mockResolvedValue({ count: 0, next: null, previous: null, results: [] })
    renderManage()
    expect((await screen.findByTestId('org-detail-owner')).textContent).toMatch(/Invited: future@example.com/)
    expect(await screen.findByTestId('org-detail-no-moderators')).toBeTruthy()
  })
  it('an older backend that does not report memberships says so instead of guessing', async () => {
    getAdminOrg.mockResolvedValue(adminOrg({ usage: undefined, limits: undefined }))
    listUsers.mockResolvedValue({ count: 1, next: null, previous: null, results: [{ ...moderator(11), moderator_memberships: undefined }] })
    renderManage()
    expect(await screen.findByText(/does not report which organization a moderator belongs to/)).toBeTruthy()
    expect(screen.getByText('Not reported by this server.')).toBeTruthy()
  })
})
