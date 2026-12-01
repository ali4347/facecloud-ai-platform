import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// A session belongs to one tab and ends when it is not used: per-tab storage, the idle sign-out, and the server's reasons.
vi.mock('../lib/api/config', () => ({ API_URL: 'http://api.test', USE_API: true }))

import { apiFetch, keepSessionAlive, SESSION_LOST_EVENT, type SessionLostDetail } from '../lib/api/client'
import { getRefreshToken, setAccessToken, setRefreshToken } from '../lib/api/tokens'
import { refreshKey, sessionKey } from '../lib/portal'
import { readSessionRaw, saveSession } from '../lib/session'
import { DEFAULT_IDLE_SECONDS, idleWindowMs, isIdle, noteActivity, rememberSessionLimits, sessionEndMessage } from '../lib/sessionPolicy'
import { useIdleSignOut } from '../lib/useIdleSignOut'
import { SessionEndedNotice } from '../components/ui/SessionEndedNotice'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const base64url = (value: object) => btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const jwtExpiringIn = (ms: number) => `${base64url({ alg: 'HS256' })}.${base64url({ exp: Math.floor((Date.now() + ms) / 1000), token_type: 'refresh' })}.sig`
let fetchMock: ReturnType<typeof vi.fn>

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  setAccessToken(null)
  fetchMock = vi.fn()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('one tab, one session', () => {
  it('keeps the refresh token and the session in this tab only, never in storage every tab shares', () => {
    setRefreshToken('R1')
    saveSession({ role: 'user', email: 'a@example.com', name: 'A', initials: 'A' })
    expect(sessionStorage.getItem(refreshKey('user'))).toBe('R1')
    expect(sessionStorage.getItem(sessionKey('user'))).toContain('a@example.com')
    expect(localStorage.getItem(refreshKey('user'))).toBeNull()
    expect(localStorage.getItem(sessionKey('user'))).toBeNull()
  })

  it('removes the old shared sessions instead of carrying them into the tab', async () => {
    localStorage.setItem(sessionKey('admin'), JSON.stringify({ role: 'admin', email: 'x@example.com' }))
    localStorage.setItem(refreshKey('admin'), 'OLD')
    localStorage.setItem('facecloud_session', JSON.stringify({ role: 'user' }))
    vi.resetModules()
    await import('../lib/portal')
    expect(localStorage.getItem(sessionKey('admin'))).toBeNull()
    expect(localStorage.getItem(refreshKey('admin'))).toBeNull()
    expect(localStorage.getItem('facecloud_session')).toBeNull()
    expect(readSessionRaw('admin')).toBeNull()
  })
})

describe('session limits', () => {
  it('uses 15 minutes for an administrator and 30 for everyone else until a sign-in says otherwise', () => {
    expect(DEFAULT_IDLE_SECONDS).toEqual({ admin: 900, moderator: 1800, user: 1800 })
    expect(idleWindowMs('admin')).toBe(900_000)
    rememberSessionLimits({ idle_timeout_seconds: 600 }, 'user')
    expect(idleWindowMs('user')).toBe(600_000)
  })

  it('counts a session as idle only after its whole window without activity', () => {
    const now = Date.now()
    noteActivity('admin', now - 14 * 60_000)
    expect(isIdle('admin', now)).toBe(false)
    noteActivity('admin', now - 15 * 60_000)
    expect(isIdle('admin', now)).toBe(true)
  })

  it('explains each way a session ends', () => {
    expect(sessionEndMessage('idle', 'admin')).toBe('You were signed out after 15 minutes of inactivity. Please sign in again.')
    expect(sessionEndMessage('idle', 'user')).toBe('You were signed out after 30 minutes of inactivity. Please sign in again.')
    expect(sessionEndMessage('expired', 'user')).toMatch(/time limit/)
    expect(sessionEndMessage(undefined, 'user')).toMatch(/expired/)
  })
})

describe('the server ending a session', () => {
  it('passes the server\'s reason on when a refresh is refused as session_idle', async () => {
    setRefreshToken('R1')
    fetchMock.mockImplementation(async (url: string) => url.endsWith('/api/auth/refresh/')
      ? json(401, { detail: 'You were signed out because the session was not used for a while.', code: 'session_idle' })
      : json(401, { detail: 'Authentication credentials were not provided.' }))
    const reasons: string[] = []
    const listen = (event: Event) => reasons.push((event as CustomEvent<SessionLostDetail>).detail.reason)
    window.addEventListener(SESSION_LOST_EVENT, listen)
    await expect(apiFetch('/api/thing/')).rejects.toBeTruthy()
    window.removeEventListener(SESSION_LOST_EVENT, listen)
    expect(reasons).toEqual(['idle'])
    expect(getRefreshToken()).toBeNull()
  })

  it('refreshes ahead of time while the person is active and less than half the window is left', async () => {
    setRefreshToken(jwtExpiringIn(5 * 60_000))
    fetchMock.mockResolvedValue(json(200, { access: 'A2', refresh: 'R2' }))
    await keepSessionAlive(30 * 60_000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(getRefreshToken()).toBe('R2')
  })

  it('leaves a fresh refresh token alone', async () => {
    setRefreshToken(jwtExpiringIn(25 * 60_000))
    await keepSessionAlive(30 * 60_000)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

function IdleProbe({ portal, onIdle }: { portal: 'admin' | 'user'; onIdle: () => void }) {
  useIdleSignOut(portal, onIdle)
  return <p>signed in</p>
}

describe('signing out after inactivity', () => {
  it('signs an administrator out once 15 minutes pass without activity', () => {
    vi.useFakeTimers()
    const onIdle = vi.fn()
    render(<IdleProbe portal="admin" onIdle={onIdle} />)
    act(() => { vi.advanceTimersByTime(14 * 60_000) })
    expect(onIdle).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(60_000 + 15_000) })
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('keeps a user signed in while they are active', () => {
    vi.useFakeTimers()
    const onIdle = vi.fn()
    render(<IdleProbe portal="user" onIdle={onIdle} />)
    for (let minute = 0; minute < 50; minute += 10) {
      act(() => { vi.advanceTimersByTime(10 * 60_000); window.dispatchEvent(new Event('keydown')) })
    }
    expect(onIdle).not.toHaveBeenCalled()
  })

  it('signs out at once when the person comes back after the window passed', () => {
    noteActivity('user', Date.now() - 31 * 60_000)
    const onIdle = vi.fn()
    render(<IdleProbe portal="user" onIdle={onIdle} />)
    act(() => { window.dispatchEvent(new Event('focus')) })
    expect(onIdle).toHaveBeenCalledTimes(1)
  })

  it('tells the person why on the sign-in page', () => {
    render(
      <MemoryRouter initialEntries={[{ pathname: '/admin/login', state: { sessionExpired: true, reason: 'idle' } }]}>
        <SessionEndedNotice portal="admin" />
      </MemoryRouter>,
    )
    expect(screen.getByRole('status').textContent).toBe('You were signed out after 15 minutes of inactivity. Please sign in again.')
  })
})
