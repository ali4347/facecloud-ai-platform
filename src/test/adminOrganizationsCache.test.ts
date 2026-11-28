import { beforeEach, describe, expect, it, vi } from 'vitest'

// The kept organization list: other admin screens reuse it for a minute; the Organizations screen asks with `fresh`.
const apiFetch = vi.fn()
vi.mock('../lib/api/client', async importOriginal => ({
  ...(await importOriginal<object>()),
  apiFetch: (...a: unknown[]) => apiFetch(...a),
  changesSoFar: () => 0,
}))
vi.mock('../lib/session', () => ({ getSession: () => ({ email: 'admin@example.test' }) }))

import { listAdminOrganizations } from '../lib/api/adminOrganizations'

const row = (status: string) => ({ id: 7, name: 'Event Planners', slug: 'ep', status, plan: 'team', is_personal: false, created_at: '', updated_at: '' })

beforeEach(() => apiFetch.mockReset())

describe('listAdminOrganizations: kept list vs fresh', () => {
  it('reuses the kept list within a minute, but `fresh` always asks the server (an owner accepted elsewhere)', async () => {
    apiFetch.mockResolvedValueOnce([row('pending_owner')]).mockResolvedValueOnce([row('active')])
    expect((await listAdminOrganizations(undefined, 'organization'))[0].status).toBe('pending_owner')
    // Another screen opening right after: the kept rows, no request.
    expect((await listAdminOrganizations(undefined, 'organization'))[0].status).toBe('pending_owner')
    expect(apiFetch).toHaveBeenCalledTimes(1)
    // The Organizations screen: always the server's answer.
    expect((await listAdminOrganizations(undefined, 'organization', { fresh: true }))[0].status).toBe('active')
    expect(apiFetch).toHaveBeenCalledTimes(2)
    expect(apiFetch.mock.calls[1][0]).toBe('/api/organizations/admin/?kind=organization')
  })

  it('a fresh answer is kept for the other screens', async () => {
    apiFetch.mockResolvedValueOnce([row('active')])
    await listAdminOrganizations(undefined, 'all', { fresh: true })
    expect((await listAdminOrganizations(undefined, 'all'))[0].status).toBe('active')
    expect(apiFetch).toHaveBeenCalledTimes(1)
  })
})
