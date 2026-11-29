import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { MyOrganization, OrganizationDetail, OrgInvitation, OrgMembership } from '../lib/api/organizations'

vi.mock('../lib/api/config', () => ({ API_URL: 'http://api.test', USE_API: true }))
const orgs = vi.fn()
const detail = vi.fn()
const members = vi.fn()
const invites = vi.fn()
const setRole = vi.fn()
const invite = vi.fn()
vi.mock('../lib/api/organizations', async importOriginal => ({
  ...(await importOriginal<object>()),
  listOrganizations: (...a: unknown[]) => orgs(...a),
  getOrganization: (...a: unknown[]) => detail(...a),
  listOrgMembers: (...a: unknown[]) => members(...a),
  listOrgInvitations: (...a: unknown[]) => invites(...a),
  setOrgMemberRole: (...a: unknown[]) => setRole(...a),
  inviteOrgMember: (...a: unknown[]) => invite(...a),
}))
vi.mock('../lib/api/moderatorConsole', async importOriginal => ({
  ...(await importOriginal<object>()),
  listOrgAuditPage: async () => ({ results: [], next: null }),
}))
vi.mock('../lib/personCache', () => {
  const caches = new Set<{ clear: () => void }>()
  return {
    personCache: <T,>() => { let v: T | undefined; const c = { get: () => v, set: (n: T) => { v = n }, clear: () => { v = undefined } }; caches.add(c); return c },
    forgetPersonCaches: () => caches.forEach(c => c.clear()),
  }
})

import { OwnerAccessGate } from '../lib/ownerPanel'
import OwnerOverview from '../pages/owner/OwnerOverview'
import OwnerUsers from '../pages/owner/OwnerUsers'
import OwnerModerator from '../pages/owner/OwnerModerator'
import { inPanel, panelBaseFor } from '../lib/panel'
import { forgetPersonCaches } from '../lib/personCache'

const owned = (over: Partial<MyOrganization> = {}): MyOrganization => ({
  id: 3, name: 'Event Planners', slug: 'event-planners', status: 'active', plan: 'free', is_personal: false, created_at: '2026-11-27T10:00:00Z',
  updated_at: '2026-11-27T10:00:00Z', membership: { id: 1, role: 'owner', status: 'active' }, capabilities: {}, ...over,
})
const orgDetail = (over: Partial<OrganizationDetail> = {}) => ({
  ...owned(), member_count: 3, limits: { users: 5, moderators: 1, members: null }, usage: { users: 3, moderators: 1, members: 1 }, ...over,
}) as OrganizationDetail
const person = (id: number, role: 'owner' | 'moderator' | 'member', name: string): OrgMembership => ({
  id, role, status: 'active', created_at: '2026-11-27T10:00:00Z', user: { id: id + 100, username: name, email: `${name}@example.test` },
}) as OrgMembership

const inPanelAt = (el: React.ReactNode) => render(
  <MemoryRouter initialEntries={['/owner']}>
    <Routes>
      <Route path="/owner" element={<OwnerAccessGate>{el}</OwnerAccessGate>} />
      <Route path="/dashboard" element={<p>personal dashboard</p>} />
    </Routes>
  </MemoryRouter>,
)

beforeEach(() => {
  for (const f of [orgs, detail, members, invites, setRole, invite]) f.mockReset()
  forgetPersonCaches()
  try { sessionStorage.clear() } catch { /* ignore */ }
  orgs.mockResolvedValue([owned()])
  detail.mockResolvedValue(orgDetail())
  members.mockResolvedValue([person(1, 'owner', 'boss'), person(2, 'moderator', 'mia'), person(3, 'member', 'sam')])
  invites.mockResolvedValue([] as OrgInvitation[])
})

describe('panel links', () => {
  it('keep a page in the panel it is shown in', () => {
    expect(panelBaseFor('/owner/queue')).toBe('/owner')
    expect(panelBaseFor('/owner')).toBe('/owner')
    expect(panelBaseFor('/moderator/queue')).toBe('/moderator')
    expect(panelBaseFor('/ownership')).toBe('/moderator')
    expect(inPanel('/owner', '/moderator/download-requests/7?organization=3')).toBe('/owner/download-requests/7?organization=3')
    expect(inPanel('/owner', '/moderator')).toBe('/owner')
    expect(inPanel('/owner', '/dashboard/organization')).toBe('/dashboard/organization')
    expect(inPanel('/moderator', '/moderator/queue')).toBe('/moderator/queue')
  })
})

describe('Owner Panel access', () => {
  it('sends someone who owns no organization back to their own dashboard', async () => {
    orgs.mockResolvedValue([owned({ membership: { id: 1, role: 'member', status: 'active' } })])
    inPanelAt(<OwnerOverview />)
    expect(await screen.findByText('personal dashboard')).toBeTruthy()
  })
})

describe('Owner Overview', () => {
  it('shows users against the plan and the one moderator, and no "Members" card', async () => {
    inPanelAt(<OwnerOverview />)
    expect(await screen.findByText('3 / 5')).toBeTruthy()
    expect(screen.getByText('1 of 1')).toBeTruthy()
    expect(screen.getByTestId('owner-card-users').textContent).toContain('2 left')
    expect(screen.queryByText(/^Members$/)).toBeNull()
    expect(screen.queryByTestId('too-many-moderators')).toBeNull()
  })

  it('asks the owner to choose when there are more moderators than the plan allows', async () => {
    members.mockResolvedValue([person(1, 'owner', 'boss'), person(2, 'moderator', 'mia'), person(4, 'moderator', 'max')])
    detail.mockResolvedValue(orgDetail({ usage: { users: 3, moderators: 2, members: 0 } }))
    inPanelAt(<OwnerOverview />)
    expect(await screen.findByTestId('too-many-moderators')).toBeTruthy()
    expect(screen.getByText('2 of 1')).toBeTruthy()
  })
})

describe('Owner Users', () => {
  it('calls people Users, and offers no second moderator', async () => {
    inPanelAt(<OwnerUsers />)
    const table = await screen.findByTestId('owner-users-table')
    await waitFor(() => expect(table.textContent).toContain('sam'))
    expect(table.textContent).toContain('User')
    expect(table.textContent).not.toMatch(/\bMember\b/)
    const moderatorOption = screen.getByRole('option', { name: /Moderator \(reviews photos\)/ }) as HTMLOptionElement
    expect(moderatorOption.disabled).toBe(true)
    expect((screen.getByRole('button', { name: 'Make moderator' }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('Owner Moderator', () => {
  it('keeps the chosen moderator and makes the others users', async () => {
    members.mockResolvedValue([person(1, 'owner', 'boss'), person(2, 'moderator', 'mia'), person(4, 'moderator', 'max')])
    detail.mockResolvedValue(orgDetail({ usage: { users: 3, moderators: 2, members: 0 } }))
    setRole.mockResolvedValue({})
    inPanelAt(<OwnerModerator />)
    expect(await screen.findByTestId('choose-moderator')).toBeTruthy()
    fireEvent.click(screen.getAllByRole('button', { name: 'Keep this moderator' })[0])
    fireEvent.click(await screen.findByRole('button', { name: 'Keep and change the others' }))
    await waitFor(() => expect(setRole).toHaveBeenCalledWith(3, 4, 'member'))
    expect(setRole).not.toHaveBeenCalledWith(3, 2, 'member')
  })

  it('appoints by e-mail when there is no moderator yet', async () => {
    members.mockResolvedValue([person(1, 'owner', 'boss'), person(3, 'member', 'sam')])
    detail.mockResolvedValue(orgDetail({ usage: { users: 2, moderators: 0, members: 1 } }))
    invite.mockResolvedValue({ id: 9, email: 'new@example.test', role: 'moderator', status: 'pending', email_status: 'sent' })
    inPanelAt(<OwnerModerator />)
    expect(await screen.findByTestId('no-moderator')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'new@example.test' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send moderator invitation' }))
    await waitFor(() => expect(invite).toHaveBeenCalledWith(3, 'new@example.test', 'moderator'))
  })
})
