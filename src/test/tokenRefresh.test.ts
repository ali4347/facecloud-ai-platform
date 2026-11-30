import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Two tabs of one portal spend the same rotating refresh token: the slower one must not sign everybody out.
vi.mock('../lib/api/config', () => ({ API_URL: 'http://api.test', USE_API: true }))

import { apiFetch } from '../lib/api/client'
import { getRefreshToken, setAccessToken, setRefreshToken } from '../lib/api/tokens'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setAccessToken(null)
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => vi.unstubAllGlobals())

describe('refresh token rotation across tabs', () => {
  it('uses the newer token another refresh stored instead of wiping it', async () => {
    setRefreshToken('R1')
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh/')) {
        const sent = JSON.parse(String(init?.body)).refresh
        if (sent === 'R1') { setRefreshToken('R2'); return json(401, { detail: 'Token is blacklisted', code: 'token_not_valid' }) } // another refresh won the race
        if (sent === 'R2') return json(200, { access: 'A3', refresh: 'R3' })
      }
      if (url.endsWith('/api/thing/')) return json(200, { ok: true, auth: (init?.headers as Record<string, string>)?.Authorization })
      return json(404, {})
    })
    await expect(apiFetch('/api/thing/')).resolves.toEqual({ ok: true, auth: 'Bearer A3' })
    expect(getRefreshToken()).toBe('R3')
  })

  it('still signs out when the stored token itself is refused', async () => {
    setRefreshToken('R1')
    fetchMock.mockImplementation(async (url: string) =>
      url.endsWith('/api/auth/refresh/') ? json(401, { detail: 'Token is blacklisted', code: 'token_not_valid' }) : json(401, { detail: 'Authentication credentials were not provided.' }))
    await expect(apiFetch('/api/thing/')).rejects.toBeTruthy()
    expect(getRefreshToken()).toBeNull()
    expect(fetchMock.mock.calls.filter(c => String(c[0]).endsWith('/api/auth/refresh/'))).toHaveLength(1)
  })
})
