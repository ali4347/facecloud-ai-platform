import { useEffect, useState } from 'react'
import { RevealOnScroll } from '../animation/RevealOnScroll'
import { CountUp } from '../animation/CountUp'
import { getPublicStats, type PublicStats } from '../../lib/api/publicStats'
import { figuresFrom } from './liveFigures'

/**
 * Live platform figures on the landing page, counted by the backend from its database. Nothing is shown until they arrive,
 * and nothing at all if they cannot be loaded: the page never falls back to made-up numbers.
 */
export function LiveStats() {
  const [stats, setStats] = useState<PublicStats | null>(null)

  useEffect(() => {
    const c = new AbortController()
    void getPublicStats(c.signal).then(s => { if (!c.signal.aborted) setStats(s) })
    return () => c.abort()
  }, [])

  if (!stats) return null
  const figures = figuresFrom(stats)
  return (
    <section className="fc-defer py-16 max-w-5xl mx-auto px-6" data-testid="live-stats">
      <div className={`grid grid-cols-2 ${figures.length === 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-4`}>
        {figures.map((f, i) => (
          <RevealOnScroll key={f.key} delay={i * 0.1}>
            <div className="fc-panel p-5 text-center space-y-2">
              <div className="text-2xl md:text-3xl font-bold text-ink tracking-tight">
                <CountUp end={f.end} prefix={f.prefix} suffix={f.suffix} decimals={f.decimals} grouping={f.grouping} duration={2.2} />
              </div>
              <p className="text-[10px] text-ink-faint font-bold uppercase tracking-wider">{f.label}</p>
            </div>
          </RevealOnScroll>
        ))}
      </div>
      <p className="text-center text-[9px] text-ink-faint mt-4 font-medium">
        Live figures from the FaceCloud platform, updated every few minutes
      </p>
    </section>
  )
}
