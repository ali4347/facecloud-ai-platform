import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { MessageSquareText, Star, ThumbsDown, Users } from 'lucide-react'
import { PageHeader } from '../../components/layout/PageHeader'
import { ChartCard } from '../../components/ui/ChartCard'
import { AsyncGate } from '../../components/admin/AsyncGate'
import { Pager } from '../../components/ui/Pager'
import { listAdminReviews, type AdminReview, type AdminReviewList } from '../../lib/api/reviews'
import { useApiResource } from '../../lib/useApiResource'
import { cn, formatDateTime } from '../../lib/utils'

const PAGE_SIZE = 20

const DEMO: AdminReviewList = {
  count: 3,
  results: [
    { id: 3, rating: 5, comment: 'The enhancement brought my old family photos back to life.', source: 'download', created_at: '2026-11-29T10:20:00Z', user_id: 7, username: 'amina', email: 'amina@example.com', full_name: 'Amina Khan' },
    { id: 2, rating: 4, comment: 'Very good. A crop tool in the editor would help.', source: 'download', created_at: '2026-11-28T15:05:00Z', user_id: 8, username: 'bilal', email: 'bilal@example.com', full_name: 'Bilal Ahmed' },
    { id: 1, rating: 3, comment: '', source: 'download', created_at: '2026-11-27T09:40:00Z', user_id: 9, username: 'sara', email: 'sara@example.com', full_name: 'sara' },
  ],
  summary: { count: 3, average: 4, distribution: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 1 }, dismissed: 1 },
}

function Stars({ value, size = 'w-4 h-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map(star => (
        <Star key={star} aria-hidden className={cn(size, star <= Math.round(value) ? 'fill-accent text-accent' : 'text-ink-faint')} />
      ))}
    </span>
  )
}

/** What people said about FaceCloud in the one-time card after their first download. Each new review also reaches the bell. */
export default function Reviews() {
  const [params] = useSearchParams()
  const highlighted = Number(params.get('id')) || null
  const [rating, setRating] = useState(0)
  const [page, setPage] = useState(1)
  /* Opening a review from the bell shows the newest reviews (all stars, first page), where a new one is, and reloads them. */
  useEffect(() => { if (highlighted) { setRating(0); setPage(1) } }, [highlighted])
  const reviews = useApiResource(
    signal => listAdminReviews({ rating: rating || undefined, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }, signal),
    () => (rating ? { ...DEMO, results: DEMO.results.filter(row => row.rating === rating), count: DEMO.results.filter(row => row.rating === rating).length } : DEMO),
    [rating, page, highlighted],
  )

  const choose = (next: number) => { setRating(current => (current === next ? 0 : next)); setPage(1) }

  return (
    <div className="space-y-6 page-enter">
      <PageHeader title="Reviews" subtitle="Star ratings and comments people sent after a download. Each person is asked once; moderators and administrators are never asked." />
      <AsyncGate state={reviews} what="the reviews">
        {data => (
          <>
            <Summary data={data} />
            <ChartCard title="All reviews" subtitle={rating ? `Showing ${rating}-star reviews (${data.count})` : `Newest first (${data.count})`}>
              <div className="flex flex-wrap items-center gap-2 mb-4" role="group" aria-label="Filter by stars">
                <button type="button" onClick={() => choose(0)} aria-pressed={rating === 0}
                  className={cn('px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer', rating === 0 ? 'bg-accent/15 text-accent border-accent/30' : 'border-line text-ink-mute hover:text-ink')}>All</button>
                {[5, 4, 3, 2, 1].map(star => (
                  <button key={star} type="button" onClick={() => choose(star)} aria-pressed={rating === star}
                    className={cn('px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer inline-flex items-center gap-1', rating === star ? 'bg-accent/15 text-accent border-accent/30' : 'border-line text-ink-mute hover:text-ink')}>
                    {star} <Star className="w-3 h-3 fill-current" aria-hidden /><span className="sr-only">stars</span>
                  </button>
                ))}
              </div>
              {data.results.length === 0 ? (
                <p className="text-xs text-ink-mute py-10 text-center">{rating ? `No ${rating}-star reviews yet.` : 'No reviews yet. People are asked after their first download.'}</p>
              ) : (
                <ul className="space-y-3">
                  {data.results.map(row => <ReviewRow key={row.id} row={row} highlighted={row.id === highlighted} />)}
                </ul>
              )}
              <Pager page={page} hasPrevious={page > 1} hasNext={page * PAGE_SIZE < data.count} onPage={setPage} />
            </ChartCard>
          </>
        )}
      </AsyncGate>
    </div>
  )
}

function Summary({ data }: { data: AdminReviewList }) {
  const { summary } = data
  const most = Math.max(1, ...Object.values(summary.distribution))
  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <div className="fc-card p-5 flex flex-col items-center justify-center text-center gap-2">
        <p className="text-[10px] font-bold uppercase tracking-widest text-ink-faint">Average rating</p>
        <p className="text-4xl font-bold text-ink" data-testid="review-average">{summary.average === null ? '—' : summary.average.toFixed(1)}<span className="text-base text-ink-mute font-semibold"> / 5</span></p>
        {summary.average !== null && <Stars value={summary.average} size="w-5 h-5" />}
        <div className="flex flex-wrap justify-center gap-4 mt-2 text-xs text-ink-mute">
          <span className="inline-flex items-center gap-1.5"><Users className="w-3.5 h-3.5" aria-hidden />{summary.count} review{summary.count === 1 ? '' : 's'}</span>
          <span className="inline-flex items-center gap-1.5"><ThumbsDown className="w-3.5 h-3.5" aria-hidden />{summary.dismissed} closed without rating</span>
        </div>
      </div>
      <ChartCard title="Ratings" subtitle="How many reviews gave each number of stars" className="lg:col-span-2">
        <ul className="space-y-2.5">
          {[5, 4, 3, 2, 1].map(star => {
            const count = summary.distribution[String(star)] ?? 0
            return (
              <li key={star} className="flex items-center gap-3 text-xs">
                <span className="w-12 inline-flex items-center gap-1 font-semibold text-ink-soft">{star} <Star className="w-3 h-3 fill-accent text-accent" aria-hidden /></span>
                <span className="flex-1 h-2.5 rounded-full bg-surface-mute overflow-hidden">
                  <span className="block h-full rounded-full bg-gradient-to-r from-accent to-accent-soft" style={{ width: `${(count / most) * 100}%` }} />
                </span>
                <span className="w-10 text-right text-ink-mute" data-testid={`review-count-${star}`}>{count}</span>
              </li>
            )
          })}
        </ul>
      </ChartCard>
    </div>
  )
}

function ReviewRow({ row, highlighted }: { row: AdminReview; highlighted: boolean }) {
  const ref = useRef<HTMLLIElement>(null)
  useEffect(() => { if (highlighted) ref.current?.scrollIntoView?.({ block: 'center' }) }, [highlighted])
  const name = row.full_name && row.full_name !== row.username ? row.full_name : row.username
  return (
    <li ref={ref} className={cn('p-4 rounded-2xl border', highlighted ? 'border-accent/40 bg-accent/[0.06]' : 'border-line bg-surface-mute')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Stars value={row.rating} />
        <span className="text-xs font-semibold text-ink">{name}</span>
        <a href={`mailto:${row.email}`} className="text-[11px] text-[#FB923C] hover:underline break-all">{row.email}</a>
        <span className="text-[10px] text-ink-faint ml-auto">{formatDateTime(row.created_at)}</span>
      </div>
      {row.comment ? (
        <p className="mt-2 text-xs text-ink whitespace-pre-wrap leading-relaxed flex gap-2"><MessageSquareText className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-ink-faint" aria-hidden />{row.comment}</p>
      ) : (
        <p className="mt-2 text-[11px] text-ink-mute italic">No comment.</p>
      )}
    </li>
  )
}
