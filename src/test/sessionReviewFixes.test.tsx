import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Review fixes for the per-tab session: keep-alive near the absolute limit, stale activity records, copied tabs and sign-out.
vi.mock('../lib/api/config', () => ({ API_URL: 'http://api.test', USE_API: true }))

import { keepSessionAlive } from '../lib/api/client'
import { logout, registerFromInvitation } from '../lib/api/auth'
import { getRefreshToken, setAccessToken, setRefreshToken } from '../lib/api/tokens'
import { activityKey, sessionKey, wasSignedInKey } from '../lib/portal'
import { clearSession, saveSession } from '../lib/session'
import { isIdle, lastActivity, noteActivity } from '../lib/sessionPolicy'
import { answerCopiedTabs, dropCopiedLogins } from '../lib/duplicateTab'

const json = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const base64url = (value: object) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const jwt = (claims: object) => `${base64url({ alg: 'HS256' })}.${base64url(claims)}.sig`
const seconds = (ms: number) => Math.floor(ms / 1000)
const MINUTE = 60_000
let fetchMock: ReturnType<typeof vi.fn>

/** A same-process stand-in for BroadcastChannel: a message reaches every other open channel of the same name. */
class FakeChannel {
  static open: FakeChannel[] = []
  onmessage: ((event: MessageEvent) => void) | null = null
  readonly name: string
  constructor(name: string) { this.name = name; FakeChannel.open.push(this) }
  postMessage(data: unknown) {
    for (const other of FakeChannel.open) {
      if (other !== this && other.name === this.name) queueMicrotask(() => other.onmessage?.({ data } as MessageEvent))
    }
  }
  close() { FakeChannel.open = FakeChannel.open.filter(channel => channel !== this) }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setAccessToken(null)
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
  FakeChannel.open = []
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('keep-alive decides on the token age', () => {
  it('does not refresh a token issued a moment ago, even when the absolute limit caps it to a few minutes', async () => {
    const now = Date.now()
    setRefreshToken(jwt({ iat: seconds(now - 10_000), exp: seconds(now + 4 * MINUTE), token_type: 'refresh' }))
    for (let tick = 0; tick < 5; tick++) await keepSessionAlive(30 * MINUTE)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refreshes once the token is half a window old', async () => {
    const now = Date.now()
    setRefreshToken(jwt({ iat: seconds(now - 16 * MINUTE), exp: seconds(now + 14 * MINUTE), token_type: 'refresh' }))
    fetchMock.mockResolvedValue(json(200, { access: 'A2', refresh: jwt({ iat: seconds(now), exp: seconds(now + 30 * MINUTE) }) }))
    await keepSessionAlive(30 * MINUTE)
    await keepSessionAlive(30 * MINUTE) // the new token is fresh: no second refresh
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})

describe('an old activity record never signs out a new sign-in', () => {
  it('signing out forgets the activity record', () => {
    noteActivity('user', Date.now() - 40 * MINUTE)
    clearSession('user')
    expect(lastActivity('user')).toBeNull()
  })

  it('a sign-in in the same tab 40 minutes after the last activity starts fresh', () => {
    noteActivity('user', Date.now() - 40 * MINUTE) // left behind by an earlier session in this tab
    expect(isIdle('user')).toBe(true)
    saveSession({ role: 'user', email: 'a@example.com', name: 'A', initials: 'A' })
    expect(isIdle('user')).toBe(false)
  })

  it('signing up from an invitation records the activity and the server\'s idle window', async () => {
    noteActivity('user', Date.now() - 40 * MINUTE)
    fetchMock.mockResolvedValue(json(201, {
      access: 'A1', refresh: 'R1', role: 'user', dashboard: 'user', user: { email: 'new@example.com' },
      session: { idle_timeout_seconds: 1800, max_age_seconds: 86400 },
    }))
    await registerFromInvitation({ fullName: 'New', email: 'new@example.com', password: 'x', passwordConfirm: 'x', invitationToken: 't' })
    expect(isIdle('user')).toBe(false)
    expect(sessionStorage.getItem('facecloud_idle:user')).toBe('1800')
  })
})

describe('signing out sends the newest refresh token', () => {
  it('refreshes first when the access token has run out, then revokes with the new token', async () => {
    const now = Date.now()
    setRefreshToken('R1')
    setAccessToken(jwt({ exp: seconds(now - MINUTE) }))
    const sent: unknown[] = []
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/api/auth/refresh/')) return json(200, { access: jwt({ exp: seconds(now + 5 * MINUTE) }), refresh: 'R2' })
      if (url.endsWith('/api/user/logout/')) { sent.push(JSON.parse(String(init?.body))); return json(204, null) }
      return json(404, {})
    })
    await logout()
    expect(sent).toEqual([{ refresh: 'R2' }])
    expect(getRefreshToken()).toBeNull()
  })

  it('does not call sign-out when the session already ended', async () => {
    setRefreshToken('R1')
    fetchMock.mockImplementation(async (url: string) => url.endsWith('/api/auth/refresh/')
      ? json(401, { detail: 'Ended.', code: 'session_idle' })
      : json(204, null))
    await logout()
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/api/user/logout/'))).toBe(false)
    expect(getRefreshToken()).toBeNull()
  })
})

describe('a duplicated tab signs in again', () => {
  it('drops a login that another open tab also holds, and asks for a plain sign-in', async () => {
    vi.stubGlobal('BroadcastChannel', FakeChannel)
    setRefreshToken('R-shared', 'user')
    saveSession({ role: 'user', email: 'a@example.com', name: 'A', initials: 'A' })
    sessionStorage.setItem(wasSignedInKey('user'), '1')
    const stop = answerCopiedTabs('original-tab')          // the tab the copy was made from
    const dropped = await dropCopiedLogins('copied-tab', 50)
    stop()
    expect(dropped).toEqual(['user'])
    expect(getRefreshToken('user')).toBeNull()
    expect(sessionStorage.getItem(sessionKey('user'))).toBeNull()
    expect(sessionStorage.getItem(wasSignedInKey('user'))).toBeNull()
    expect(sessionStorage.getItem(activityKey('user'))).toBeNull()
  })

  it('keeps the login when no other tab holds it', async () => {
    vi.stubGlobal('BroadcastChannel', FakeChannel)
    setRefreshToken('R-mine', 'user')
    expect(await dropCopiedLogins('only-tab', 50)).toEqual([])
    expect(getRefreshToken('user')).toBe('R-mine')
  })

  it('never answers its own question', async () => {
    vi.stubGlobal('BroadcastChannel', FakeChannel)
    setRefreshToken('R-mine', 'user')
    const stop = answerCopiedTabs('same-tab')
    expect(await dropCopiedLogins('same-tab', 50)).toEqual([])
    stop()
    expect(getRefreshToken('user')).toBe('R-mine')
  })

  it('sends only a fingerprint of the token, never the token', async () => {
    vi.stubGlobal('BroadcastChannel', FakeChannel)
    setRefreshToken('R-secret-token', 'user')
    const heard: unknown[] = []
    const listener = new FakeChannel('facecloud-login-tabs')
    listener.onmessage = event => heard.push(event.data)
    await dropCopiedLogins('asking-tab', 20)
    listener.close()
    expect(heard).toHaveLength(1)
    expect(JSON.stringify(heard)).not.toContain('R-secret-token')
  })

  it('does nothing without BroadcastChannel', async () => {
    vi.stubGlobal('BroadcastChannel', undefined)
    setRefreshToken('R-mine', 'user')
    expect(await dropCopiedLogins('tab', 20)).toEqual([])
    expect(getRefreshToken('user')).toBe('R-mine')
  })
})
