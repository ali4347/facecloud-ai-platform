import { loginStore, refreshKey, wasSignedInKey, type Portal } from './portal'
import { clearTokens } from './api/tokens'
import { clearSession } from './session'

/**
 * A copied tab must sign in again.
 *
 * Signed-in state lives in the tab's sessionStorage, so a new tab or a pasted link starts signed out. But the browser's
 * "Duplicate tab", and reopening a closed tab, COPY sessionStorage: the copy would start signed in, holding the very
 * same refresh token as the original. Refresh tokens rotate, so whichever of the two refreshed second would be thrown
 * out a few minutes later with "Your session has expired".
 *
 * So, when a page opens holding a refresh token, it asks the other open FaceCloud tabs (BroadcastChannel, same site only)
 * whether one of them holds the same token. Only a SHA-256 fingerprint of the token is ever sent, never the token. If a
 * tab answers, this one is the copy: its login is dropped and it asks for the sign-in, like any new tab. The original
 * keeps its session untouched. A reload of a tab is not a copy and skips the question.
 */

const CHANNEL = 'facecloud-login-tabs'
const PORTALS: Portal[] = ['user', 'admin', 'moderator']
/** How long to wait for another tab to answer. Tabs answer within a few milliseconds; this is the ceiling. */
export const ANSWER_WAIT_MS = 250

interface Question { kind: 'who-holds'; from: string; portal: Portal; fingerprint: string }
interface Answer { kind: 'i-hold'; to: string; portal: Portal; fingerprint: string }

function newTabId(): string {
  try { return crypto.randomUUID() } catch { return `${Date.now()}-${Math.random()}` }
}

/** This page's own id, so it never answers its own question. */
const THIS_TAB = newTabId()

async function fingerprint(token: string): Promise<string | null> {
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
  } catch {
    return null // no Web Crypto (an insecure page): the check is skipped
  }
}

function storedRefresh(portal: Portal): string | null {
  try { return loginStore()?.getItem(refreshKey(portal)) ?? null } catch { return null }
}

function channel(): BroadcastChannel | null {
  try { return typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null } catch { return null }
}

function reloaded(): boolean {
  try {
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    return entry?.type === 'reload'
  } catch {
    return false
  }
}

/** Answer other tabs that ask whether this tab holds their token. Returns a function that stops answering. */
export function answerCopiedTabs(tabId: string = THIS_TAB): () => void {
  const bus = channel()
  if (!bus) return () => {}
  bus.onmessage = async (event: MessageEvent<Question>) => {
    const question = event.data
    if (!question || question.kind !== 'who-holds' || question.from === tabId) return
    const mine = storedRefresh(question.portal)
    if (!mine || (await fingerprint(mine)) !== question.fingerprint) return
    const answer: Answer = { kind: 'i-hold', to: question.from, portal: question.portal, fingerprint: question.fingerprint }
    try { bus.postMessage(answer) } catch { /* the asking tab closed */ }
  }
  return () => { bus.onmessage = null; bus.close() }
}

/**
 * Drop the login of every portal whose refresh token another open tab also holds (this tab is then a copy). Resolves
 * with the portals dropped. Without BroadcastChannel or Web Crypto it does nothing, as before.
 */
export async function dropCopiedLogins(tabId: string = THIS_TAB, waitMs: number = ANSWER_WAIT_MS): Promise<Portal[]> {
  const held = PORTALS.map(portal => ({ portal, token: storedRefresh(portal) })).filter(entry => entry.token)
  if (held.length === 0) return []
  const bus = channel()
  if (!bus) return []
  const asked = new Map<string, Portal>()
  for (const { portal, token } of held) {
    const print = await fingerprint(token as string)
    if (print) asked.set(`${portal}:${print}`, portal)
  }
  if (asked.size === 0) { bus.close(); return [] }
  const copies = new Set<Portal>()
  bus.onmessage = (event: MessageEvent<Answer>) => {
    const answer = event.data
    if (answer?.kind !== 'i-hold' || answer.to !== tabId) return
    const portal = asked.get(`${answer.portal}:${answer.fingerprint}`)
    if (portal) copies.add(portal)
  }
  for (const [key, portal] of asked) {
    const question: Question = { kind: 'who-holds', from: tabId, portal, fingerprint: key.slice(portal.length + 1) }
    try { bus.postMessage(question) } catch { /* nothing to ask */ }
  }
  await new Promise(resolve => setTimeout(resolve, waitMs))
  bus.onmessage = null
  bus.close()
  for (const portal of copies) {
    clearTokens(portal)
    clearSession(portal)
    // A plain "please sign in", not "your session has expired": nothing expired, this tab is simply new.
    try { loginStore()?.removeItem(wasSignedInKey(portal)) } catch { /* nothing stored */ }
  }
  return [...copies]
}

/**
 * Run once before the app renders: a copied tab drops its copied login, then every tab starts answering the copies
 * opened after it. A reload of the same tab is not a copy, so it starts at once.
 */
export async function settleCopiedTab(): Promise<void> {
  try {
    if (!reloaded()) await dropCopiedLogins()
  } catch {
    // Never block the app on this check.
  }
  answerCopiedTabs()
}
