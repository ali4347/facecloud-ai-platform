import { API_URL, USE_API } from './api/config'

/** The one API host a real, live account belongs to. */
export const PRODUCTION_API_HOST = 'api.facecloudai.com'

const LOCAL_PAGE_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|.*\.local)$/i

/**
 * A line for the sign-in screens when someone may be trying an account that lives on a different server than the one this page talks to
 * (an account created on the live site does not exist on a local backend, and the backend rightly answers with the same generic message).
 * `null` on the production site talking to the production API, and in the demo build. Never a replacement for the error itself.
 */
export function signinHostNote(apiUrl: string = API_URL, useApi: boolean = USE_API, pageHost: string = typeof window === 'undefined' ? '' : window.location.hostname): string | null {
  if (!useApi || !apiUrl) return null
  let host = ''
  try { host = new URL(apiUrl).host } catch { return null }
  const apiHostName = host.replace(/:\d+$/, '').toLowerCase()
  const nonProduction = apiHostName !== PRODUCTION_API_HOST || LOCAL_PAGE_HOST.test(pageHost)
  if (!nonProduction) return null
  return `Signing in against ${host}. An account created on another server (for example the live site) does not exist here.`
}
