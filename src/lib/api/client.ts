import { API_URL } from './config'
import { getAccessToken, getRefreshToken, setAccessToken, setRefreshToken, clearTokens } from './tokens'
import { currentPortal } from '../portal'
import { scrubVendor } from '../brandText'
import type { SessionEndReason } from '../sessionPolicy'

export class ApiError extends Error {
  readonly status: number
  /** Parsed body, when the server sent one. Field errors live here. */
  readonly body: unknown

  constructor(status: number, message: string, body?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.body = body
  }

  /** The backend answers 404 — not 403 — for someone else's record. */
  get isNotFound() { return this.status === 404 }
  get isUnauthorized() { return this.status === 401 }
  get isForbidden() { return this.status === 403 }
  get isThrottled() { return this.status === 429 }
}

/**
 * A few backend errors arrive as the text of a Python object, "[ErrorDetail(string='…', code='invalid')]" (the batch
 * retry refusal does). Show the sentence inside, not the object.
 */
function plain(text: string): string {
  const inside = text.match(/ErrorDetail\(string=(["'])(.*?)\1,\s*code=/)
  return inside ? inside[2] : text
}

/** "Request was throttled. Expected available in 3405 seconds." becomes a sentence a person can act on. */
function throttledSentence(text: string): string {
  const seconds = Number(text.match(/available in (\d+) second/i)?.[1])
  if (!Number.isFinite(seconds)) return 'Too many requests. Please wait a little and try again.'
  const wait = seconds < 90 ? `${seconds} seconds` : seconds < 5400 ? `about ${Math.round(seconds / 60)} minutes` : `about ${Math.round(seconds / 3600)} hours`
  return `Too many requests. You can try again in ${wait}.`
}

/** Pull a readable sentence out of DRF's several error shapes. */
function messageFrom(body: unknown, status: number): string {
  if (status === 429) return throttledSentence(JSON.stringify(body ?? ''))
  if (typeof body === 'string' && body.trim()) return plain(body)
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>
    const detail = record.detail
    if (typeof detail === 'string') return plain(detail)
    if (Array.isArray(detail) && typeof detail[0] === 'string') return plain(detail[0])
    // Field errors: {"email": ["already in use"]}
    for (const value of Object.values(record)) {
      if (typeof value === 'string') return plain(value)
      if (Array.isArray(value) && typeof value[0] === 'string') return plain(value[0])
    }
  }
  return `Request failed (${status}).`
}

/** True when the backend says the access token expired rather than was revoked. */
function isExpiredToken(body: unknown): boolean {
  return Boolean(
    body && typeof body === 'object' && (body as Record<string, unknown>).code === 'token_not_valid'
  )
}

/* One refresh at a time.
   When several requests expire together they would each fire a refresh, and
   because refresh tokens rotate only the first would succeed — the rest would
   invalidate the session they were trying to save. Everyone waits on the same
   promise instead. */
/** `invalid`: the refresh token is no good, sign in again. `unavailable`: the server could not answer, so the session may still be fine. */
type RefreshOutcome = 'ok' | 'invalid' | 'unavailable'
let refreshInFlight: Promise<RefreshOutcome> | null = null

/** Fired when the session cannot be recovered; the app shell sends the person back to sign in. `detail.reason` says why. */
export const SESSION_LOST_EVENT = 'facecloud:session-lost'
export interface SessionLostDetail { reason: SessionEndReason }

/** Why the server last refused a refresh: its idle window passed (`session_idle`) or its absolute limit (`session_expired`). */
let refusedBecause: SessionEndReason | null = null

function endReasonOf(body: unknown): SessionEndReason | null {
  const code = body && typeof body === 'object' ? (body as Record<string, unknown>).code : null
  return code === 'session_idle' ? 'idle' : code === 'session_expired' ? 'expired' : null
}

function announceSessionLost(): void {
  if (typeof window === 'undefined') return
  const detail: SessionLostDetail = { reason: refusedBecause ?? 'ended' }
  refusedBecause = null
  window.dispatchEvent(new CustomEvent<SessionLostDetail>(SESSION_LOST_EVENT, { detail }))
}

async function refreshAccessToken(): Promise<RefreshOutcome> {
  if (refreshInFlight) return refreshInFlight

  refreshInFlight = (async (): Promise<RefreshOutcome> => {
    let refresh = getRefreshToken()
    if (!refresh) return 'invalid'
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const response = await fetch(`${API_URL}/api/auth/refresh/`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh }),
        })
        if (!response.ok) {
          // A server error says nothing about the token, so it is kept for the next try.
          if (response.status >= 500) return 'unavailable'
          /* The session ended on the server (not used within its idle window, or past its absolute limit): sign in again. */
          const reason = endReasonOf(await response.clone().json().catch(() => null))
          if (reason) { refusedBecause = reason; clearTokens(); return 'invalid' }
          /* A refresh still on its way in this tab may have spent the same token a moment earlier and stored the new one.
             That newer token is still good: use it, and never wipe it. */
          const stored = getRefreshToken()
          if (stored && stored !== refresh) { refresh = stored; continue }
          clearTokens()
          return 'invalid'
        }
        const data = await response.json()
        setAccessToken(data.access ?? null)
        // The response carries a new refresh token; the old one is now dead.
        if (data.refresh) setRefreshToken(data.refresh)
        return data.access ? 'ok' : 'invalid'
      }
      return 'invalid'
    } catch {
      return 'unavailable'
    } finally {
      refreshInFlight = null
    }
  })()

  return refreshInFlight
}

/** When a JWT was issued (`iat`) and when it stops being valid (`exp`), in milliseconds since 1970, or null when unreadable. */
function claimsOf(token: string): { issued: number | null; expiry: number | null } {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const claims = JSON.parse(atob(part + '='.repeat((4 - (part.length % 4)) % 4)))
    return {
      issued: typeof claims.iat === 'number' ? claims.iat * 1000 : null,
      expiry: typeof claims.exp === 'number' ? claims.exp * 1000 : null,
    }
  } catch {
    return { issued: null, expiry: null }
  }
}

/**
 * Called while the person is active in the page. The server ends a session whose refresh token is not used within the
 * idle window, and a person can read or edit for a long time without sending a request; so once the refresh token is
 * half a window old, refresh it now. The decision is on the token's AGE, not on the time it has left: near the session's
 * absolute limit the server caps every new token's expiry at that limit, so "time left" never grows again and would ask
 * for a refresh on every activity tick. A refusal means the session already ended: say so like any other.
 */
export async function keepSessionAlive(idleWindowMs: number): Promise<void> {
  const refresh = getRefreshToken()
  if (!refresh) return
  const { issued, expiry } = claimsOf(refresh)
  const now = Date.now()
  if (issued !== null) {
    if (now - issued < idleWindowMs / 2) return
  } else if (expiry === null || expiry - now > idleWindowMs / 2) {
    return
  }
  if ((await refreshAccessToken()) === 'invalid') announceSessionLost()
}

/**
 * The refresh token to send when signing out. When the access token has run out, the sign-out request would be refused,
 * refreshed and sent again with the token from BEFORE that refresh (already replaced, so the server could not use it);
 * refresh first instead, and send the newest token. Null when there is no session left to end.
 */
export async function refreshTokenForSignOut(): Promise<string | null> {
  if (!getRefreshToken()) return null
  const access = getAccessToken()
  const accessExpiry = access ? claimsOf(access).expiry : null
  if (accessExpiry === null || accessExpiry - Date.now() < 10_000) {
    const outcome = await refreshAccessToken()
    refusedBecause = null // the person is signing out anyway: a refusal here must not colour a later "session ended" message
    if (outcome !== 'ok') return null
  }
  return getRefreshToken()
}

export interface RequestOptions {
  method?: string
  /** Sent as JSON. Use `formData` for file uploads instead. */
  body?: unknown
  formData?: FormData
  /** Skip the Authorization header — for login, register, password reset. */
  anonymous?: boolean
  signal?: AbortSignal
  /**
   * The caller shows a download-approval refusal itself (the download-request pages), so the app-wide
   * "Request download access" dialog is not opened for it. See DOWNLOAD_APPROVAL_REFUSED.
   */
  handlesApprovalRefusal?: boolean
}

/**
 * Fired when an organization that requires download approval refused a file (403 `download_approval_required`).
 * `detail` is an ApprovalRefusalDetail. One listener (DownloadAccessHost, in the user portal) offers
 * "Request download access", so every download button gets the same help without handling it one by one.
 */
export const DOWNLOAD_APPROVAL_REFUSED = 'facecloud:download-approval-refused'

export interface ApprovalRefusalDetail {
  /** The API path that refused, e.g. /api/images/12/download/. */
  path: string
  /** no_grant, expired, revoked, used_up, not_approved, not_a_member, organization_suspended or bulk_not_allowed. */
  reason: string
  /** The server's sentence. */
  message: string
}

/** The parts of a 403 `download_approval_required` answer, or null for any other error. */
export function approvalRefusalOf(body: unknown): { reason: string; message: string } | null {
  if (!body || typeof body !== 'object') return null
  const record = body as Record<string, unknown>
  if (record.code !== 'download_approval_required') return null
  return {
    reason: typeof record.reason === 'string' ? record.reason : 'no_grant',
    message: typeof record.detail === 'string' ? record.detail : 'This image has not been approved for download.',
  }
}

function announceApprovalRefusal(path: string, status: number, body: unknown, options: RequestOptions) {
  if (status !== 403 || options.handlesApprovalRefusal) return
  const refusal = approvalRefusalOf(body)
  if (!refusal || typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<ApprovalRefusalDetail>(DOWNLOAD_APPROVAL_REFUSED, { detail: { path, ...refusal } }))
}

/**
 * Previews the server reduced and watermarked because the image's organization requires download approval
 * and the viewer holds none (response header `X-Preview-Restricted: approval-required`). Kept by Blob, so
 * every existing loader keeps returning a plain Blob and AuthedImage can still say "Preview only".
 */
const restrictedPreviews = new WeakSet<Blob>()
export const isRestrictedPreview = (blob: Blob): boolean => restrictedPreviews.has(blob)

/**
 * One call to the API, returned unparsed.
 *
 * Adds the bearer token, and on an expired access token refreshes once and
 * retries. A revoked token is not retried: refreshing cannot fix it, so the
 * caller is told to send the person back to sign in. `apiFetch` reads JSON out
 * of this; `apiFetchBlob` reads binary, so neither has to repeat the auth.
 */
async function request(path: string, options: RequestOptions = {}): Promise<Response> {
  if (!API_URL) {
    throw new ApiError(0, 'No API URL is configured. Set VITE_API_URL.')
  }

  /* After a page reload the access token is gone -- it lives in memory only --
     while the refresh token is still on disk. Exchanging it here rather than
     waiting for a 401 is what keeps someone signed in across a refresh: the
     401 for a *missing* credential carries no `token_not_valid` code, so the
     retry path below cannot recognise it and would sign the person out while
     a perfectly good refresh token sat unused. */
  if (!getAccessToken() && !options.anonymous && getRefreshToken()) {
    if ((await refreshAccessToken()) === 'unavailable') {
      throw new ApiError(503, 'FaceCloud could not reach the server to restore your session. Please try again in a moment.')
    }
  }

  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = {}
    if (!options.formData) headers['Content-Type'] = 'application/json'

    const token = getAccessToken()
    if (token && !options.anonymous) headers.Authorization = `Bearer ${token}`

    try {
      return await fetch(`${API_URL}${path}`, {
        method: options.method ?? (options.body || options.formData ? 'POST' : 'GET'),
        headers,
        body: options.formData ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
        signal: options.signal,
      })
    } catch (caught) {
      // A cancelled request is the caller's own doing. Anything else is the network: the browser's wording for it
      // ("Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource") says nothing useful.
      if (caught instanceof DOMException && caught.name === 'AbortError') throw caught
      throw new ApiError(0, 'FaceCloud could not reach the server. Check your internet connection and try again.')
    }
  }

  let response = await send()

  if (response.status === 401 && !options.anonymous) {
    const body = await response.clone().json().catch(() => null)
    if (isExpiredToken(body) && (await refreshAccessToken()) === 'ok') {
      response = await send()
    }
  }

  /* Still refused after every recovery: the session is gone. Say so once, so the app can sign the person
     out instead of leaving them on a page full of "credentials were not provided". */
  if (response.status === 401 && !options.anonymous) {
    clearTokens()
    announceSessionLost()
  }

  return response
}

/**
 * The body is not JSON: an error page (Django's debug page after a crash, a 404 page) or the wrong server altogether.
 * Say what that usually means instead of the browser's "Unexpected token '<'".
 */
function pageInsteadOfJson(status: number): ApiError {
  const message = status >= 500
    ? `The server had an internal error (HTTP ${status}). The backend terminal shows why; after updating the backend, run "python manage.py migrate" and restart it.`
    : status === 404
      ? 'The server does not know this address (HTTP 404). The backend may be an older version, or VITE_API_URL points to the wrong place.'
      : status >= 400
        ? `The server answered with an error page instead of data (HTTP ${status}).`
        : 'This address answered with a web page, not the API. Check that VITE_API_URL points to the backend.'
  return new ApiError(status, message)
}

/**
 * Reads that are asking for the same thing at the same moment share one request.
 *
 * A page is built from several parts (the sidebar, the top bar, the screen itself) that each ask for the same list when
 * they appear, so one page load used to send the same GET up to eight times and used up the server's hourly allowance
 * (1000 requests per person) in a few dozen page views. Only requests *in flight* are shared: once one answers, the next
 * ask goes to the server again, so nothing is ever served stale. A caller's own `signal` still cancels its own wait.
 */
const sharedReads = new Map<string, Promise<unknown>>()
/** Changes (POST, PATCH, DELETE with a JSON body) that are on their way, by what they ask for. */
const sharedChanges = new Map<string, Promise<unknown>>()

/** How many changes (anything that is not a read) this page has made so far; a cached list is stale once this number moves. */
let changesMade = 0
export const changesSoFar = (): number => changesMade

const waitFor = <T>(shared: Promise<T>, signal?: AbortSignal): Promise<T> => {
  if (!signal) return shared
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException('Aborted', 'AbortError'))
    signal.addEventListener('abort', onAbort, { once: true })
    shared.then(
      value => { signal.removeEventListener('abort', onAbort); resolve(value) },
      error => { signal.removeEventListener('abort', onAbort); reject(error) },
    )
  })
}

/** One call to the API, with a JSON body in and a parsed body out. */
export function apiFetch<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? (options.body || options.formData ? 'POST' : 'GET')
  // Anything that changes data ends the sharing, so a read that follows a change always asks the server afresh.
  if (method !== 'GET') {
    changesMade += 1; sharedReads.clear()
    if (options.formData) return load<T>(path, options)
    /* The same change asked for twice while the first is still on its way (a double click, a form submitted twice) is
       one change: the second ask waits for the first one's answer instead of sending it again. */
    const same = `${currentPortal()}|${method}|${path}|${JSON.stringify(options.body ?? null)}`
    let pending = sharedChanges.get(same) as Promise<T> | undefined
    if (!pending) {
      const started: Promise<T> = load<T>(path, { ...options, signal: undefined }).finally(() => { if (sharedChanges.get(same) === started) sharedChanges.delete(same) })
      pending = started
      sharedChanges.set(same, started)
    }
    return waitFor(pending, options.signal)
  }
  const key = `${currentPortal()}|${options.anonymous ? 'anon' : 'auth'}|${path}`
  let shared = sharedReads.get(key) as Promise<T> | undefined
  if (!shared) {
    const started: Promise<T> = load<T>(path, { ...options, signal: undefined }).finally(() => { if (sharedReads.get(key) === started) sharedReads.delete(key) })
    shared = started
    sharedReads.set(key, started)
  }
  return waitFor(shared, options.signal)
}

async function load<T>(path: string, options: RequestOptions): Promise<T> {
  const response = await request(path, options)

  if (response.status === 204) return undefined as T

  const text = scrubVendor(await response.text())
  let parsed: unknown = null
  if (text) {
    try { parsed = JSON.parse(text) } catch { throw pageInsteadOfJson(response.status) }
  }

  if (!response.ok) {
    announceApprovalRefusal(path, response.status, parsed, options)
    throw new ApiError(response.status, messageFrom(parsed, response.status), parsed)
  }
  return parsed as T
}

/**
 * One call to the API that answers with a file rather than JSON.
 *
 * Needed because the API authenticates with a bearer header, which an
 * `<img src>` or `<a download>` cannot send: the bytes have to be fetched here
 * and handed to the browser as an object URL. An error still comes back as
 * JSON, so it is parsed the same way and raised as the same ApiError.
 */
export async function apiFetchBlob(path: string, options: RequestOptions = {}): Promise<Blob> {
  const response = await request(path, options)

  if (!response.ok) {
    const parsed = await response.json().catch(() => null)
    announceApprovalRefusal(path, response.status, parsed, options)
    throw new ApiError(response.status, messageFrom(parsed, response.status), parsed)
  }
  const blob = await response.blob()
  if (response.headers.get('X-Preview-Restricted') === 'approval-required') restrictedPreviews.add(blob)
  return blob
}

/**
 * A file download that also says what the server called it (Content-Disposition), for the approved-download
 * routes whose name is decided on the server (a single approved image, or the ZIP of a request).
 */
export async function apiFetchFile(path: string, options: RequestOptions = {}): Promise<{ blob: Blob; filename: string | null }> {
  const response = await request(path, options)
  if (!response.ok) {
    const parsed = await response.json().catch(() => null)
    announceApprovalRefusal(path, response.status, parsed, options)
    throw new ApiError(response.status, messageFrom(parsed, response.status), parsed)
  }
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const match = disposition.match(/filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i)
  const filename = match ? decodeURIComponent(match[1] ?? match[2]) : null
  return { blob: await response.blob(), filename }
}
