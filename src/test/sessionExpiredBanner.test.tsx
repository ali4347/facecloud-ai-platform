import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'

// "Your session has expired" must mean a session of THIS portal ended, never a cookie of another localhost app or a sign-out the person chose.
vi.mock('../lib/api/config', () => ({ API_URL: 'http://api.test', USE_API: true }))

import { ProtectedRoute } from '../components/layout/ProtectedRoute'
import { logout } from '../lib/api/auth'
import { setRefreshToken } from '../lib/api/tokens'
import { wasSignedInKey } from '../lib/portal'

function LoginProbe() {
  const state = useLocation().state as { sessionExpired?: boolean } | null
  return <p>{state?.sessionExpired ? 'banner: expired' : 'banner: none'}</p>
}

function visitProtected() {
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="/dashboard" element={<ProtectedRoute allowedRole="user"><p>dashboard</p></ProtectedRoute>} />
        <Route path="/login" element={<LoginProbe />} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  document.cookie = 'riverlink_session=abc; path=/'          // another app on another localhost port
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 204 })))
})
afterEach(() => {
  document.cookie = 'riverlink_session=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/'
  vi.unstubAllGlobals()
})

describe('session expired banner', () => {
  it('is not shown to someone who never signed in to this portal, even with other cookies around', () => {
    visitProtected()
    expect(screen.getByText('banner: none')).toBeTruthy()
  })

  it('is not shown in a new tab: the "was signed in" mark belongs to the tab that had the session', () => {
    localStorage.setItem(wasSignedInKey('user'), '1')   // an old shared mark is not this tab's
    visitProtected()
    expect(screen.getByText('banner: none')).toBeTruthy()
  })

  it('is shown when this portal had a session that is now gone', () => {
    sessionStorage.setItem(wasSignedInKey('user'), '1')
    visitProtected()
    expect(screen.getByText('banner: expired')).toBeTruthy()
  })

  it('is not shown after the person signed out themselves', async () => {
    sessionStorage.setItem(wasSignedInKey('user'), '1')
    setRefreshToken('R1')
    await logout()
    expect(sessionStorage.getItem(wasSignedInKey('user'))).toBeNull()
    visitProtected()
    expect(screen.getByText('banner: none')).toBeTruthy()
  })
})
