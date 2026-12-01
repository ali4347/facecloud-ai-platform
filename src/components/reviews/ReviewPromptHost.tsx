import { useEffect, useRef, useState } from 'react'
import { CheckCircle2, Loader2, Star } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { GradientButton } from '../ui/GradientButton'
import { USE_API } from '../../lib/api/config'
import { ApiError } from '../../lib/api/client'
import { COMMENT_LIMIT, dismissReview, getReviewPrompt, submitReview } from '../../lib/api/reviews'
import { DOWNLOAD_DONE_EVENT } from '../../lib/downloadDone'
import { cn } from '../../lib/utils'

const STAR_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent']
/** A moment for the browser to start saving the file before the card covers the page. */
export const SHOW_DELAY_MS = 700

type Phase = 'closed' | 'asking' | 'sending' | 'thanks' | 'already'

/* Set in this tab when "Not now" could not reach the server, so the card is not shown again here; the dismissal is retried
   on the next download instead. */
const PENDING_DISMISS_KEY = 'facecloud.review.pendingDismiss'

function markPendingDismiss(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(PENDING_DISMISS_KEY, '1')
    else sessionStorage.removeItem(PENDING_DISMISS_KEY)
  } catch {
    // Blocked storage: the page-level guard still keeps the card away for this page.
  }
}

function pendingDismiss(): boolean {
  try { return sessionStorage.getItem(PENDING_DISMISS_KEY) === '1' } catch { return false }
}

/** Record "Not now" on the server, trying a second time after a short wait. */
async function dismissWithRetry(): Promise<void> {
  try {
    await dismissReview()
    markPendingDismiss(false)
  } catch {
    markPendingDismiss(true)
    await new Promise(resolve => window.setTimeout(resolve, 3000))
    try { await dismissReview(); markPendingDismiss(false) } catch { /* retried on the next download */ }
  }
}

/**
 * Mounted once in the user portal. After the first successful download it asks the server whether to show the
 * "How was FaceCloud?" card; the server says yes at most once per person, ever. Sending a review or closing the card
 * ("Not now", the X, Escape or a click outside) both answer it, so it never comes back. Moderators and administrators
 * have their own portals, where this host is not mounted (and the server would say no to them anyway).
 */
export function ReviewPromptHost() {
  const [phase, setPhase] = useState<Phase>('closed')
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  /* Once the server has said no (or the card has been answered), this page never asks again. */
  const settled = useRef(false)
  const checking = useRef(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (!USE_API) return
    const onDownload = () => {
      if (settled.current || checking.current) return
      if (pendingDismiss()) { settled.current = true; void dismissWithRetry(); return }
      checking.current = true
      getReviewPrompt()
        .then(prompt => {
          if (!prompt.should_ask) { settled.current = true; return }
          settled.current = true
          timer.current = window.setTimeout(() => setPhase('asking'), SHOW_DELAY_MS)
        })
        .catch(() => { /* not asked this time; the next download tries again */ })
        .finally(() => { checking.current = false })
    }
    window.addEventListener(DOWNLOAD_DONE_EVENT, onDownload)
    return () => { window.removeEventListener(DOWNLOAD_DONE_EVENT, onDownload); window.clearTimeout(timer.current) }
  }, [])

  if (phase === 'closed') return null

  const notNow = () => {
    setPhase('closed')
    void dismissWithRetry()
  }

  const send = async () => {
    if (!rating) return
    setPhase('sending')
    setError('')
    try {
      await submitReview(rating, comment.trim())
      setPhase('thanks')
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 409) {
        // Already answered, for example in another tab: thank them only if that answer really was a review.
        const earlier = (caught.body as { status?: string } | undefined)?.status
        setPhase(earlier === 'submitted' ? 'thanks' : 'already')
        return
      }
      setError(caught instanceof Error && caught.message ? caught.message : 'Could not send your review. Please try again.')
      setPhase('asking')
    }
  }

  if (phase === 'thanks') {
    return (
      <Modal title="Thank you!" onClose={() => setPhase('closed')} footer={<GradientButton size="sm" onClick={() => setPhase('closed')}>Close</GradientButton>}>
        <p className="flex items-start gap-2 text-ink">
          <CheckCircle2 className="w-5 h-5 flex-shrink-0 text-emerald-500" aria-hidden />
          <span>Your review was sent to the FaceCloud team. It helps us make the app better.</span>
        </p>
      </Modal>
    )
  }

  if (phase === 'already') {
    return (
      <Modal title="Already answered" onClose={() => setPhase('closed')} footer={<GradientButton size="sm" onClick={() => setPhase('closed')}>Close</GradientButton>}>
        <p className="text-ink">You already answered this question earlier, so this review was not saved. Thank you for using FaceCloud.</p>
      </Modal>
    )
  }

  const sending = phase === 'sending'
  const shown = hover || rating
  return (
    <Modal
      title="How was FaceCloud?"
      onClose={notNow}
      busy={sending}
      footer={(
        <>
          <GradientButton variant="secondary" size="sm" onClick={notNow} disabled={sending}>Not now</GradientButton>
          <GradientButton size="sm" onClick={() => void send()} disabled={!rating || sending}
            leftIcon={sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden /> : undefined}>
            {sending ? 'Sending…' : 'Send review'}
          </GradientButton>
        </>
      )}
    >
      <p className="text-ink">Your download is ready. How would you rate your experience?</p>
      <div className="flex flex-col items-center gap-1.5 py-1">
        <div role="radiogroup" aria-label="Your rating" className="flex gap-1.5" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map(star => (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={rating === star}
              aria-label={`${star} star${star > 1 ? 's' : ''}`}
              disabled={sending}
              onClick={() => setRating(star)}
              onMouseEnter={() => setHover(star)}
              onFocus={() => setHover(star)}
              onBlur={() => setHover(0)}
              className="p-1 rounded-lg cursor-pointer transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Star className={cn('w-8 h-8 transition-colors', star <= shown ? 'fill-accent text-accent' : 'text-ink-mute')} aria-hidden />
            </button>
          ))}
        </div>
        <span className="text-xs font-medium text-ink-soft h-4" aria-live="polite">{STAR_WORDS[shown]}</span>
      </div>
      <label className="block">
        <span className="block text-xs font-medium text-ink-soft mb-1.5">Comments or recommendations <span className="text-ink-mute font-normal">(optional)</span></span>
        <textarea
          value={comment}
          onChange={event => setComment(event.target.value.slice(0, COMMENT_LIMIT))}
          disabled={sending}
          rows={4}
          maxLength={COMMENT_LIMIT}
          placeholder="What did you like? What should we improve?"
          className="w-full rounded-2xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-mute focus:outline-none focus:border-accent resize-none"
        />
        <span className="block text-right text-[11px] text-ink-mute">{comment.length}/{COMMENT_LIMIT}</span>
      </label>
      {error && <p role="alert" className="text-xs text-red-500">{error}</p>}
      <p className="text-[11px] text-ink-mute">We only ask once. Your review is seen by the FaceCloud administrators.</p>
    </Modal>
  )
}
