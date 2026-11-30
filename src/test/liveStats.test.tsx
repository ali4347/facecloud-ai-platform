import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'

// The landing page's figures come from the backend's database (GET /api/public/stats/); nothing made-up is ever shown.
vi.mock('../lib/api/config', () => ({ API_URL: 'http://api.test', USE_API: true }))
vi.mock('../lib/api/client', () => ({ apiFetch: vi.fn() }))
vi.mock('framer-motion', async importOriginal => ({ ...(await importOriginal<typeof import('framer-motion')>()), useInView: () => true, useReducedMotion: () => true }))
vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } })

import { apiFetch } from '../lib/api/client'
import { readPublicStats } from '../lib/api/publicStats'
import { LiveStats } from '../components/landing/LiveStats'
import { figuresFrom } from '../components/landing/liveFigures'

const fetchMock = vi.mocked(apiFetch)
const full = { images_processed: 12480, faces_detected: 15312, face_detection_rate: 0.9361, avg_processing_seconds: 3.42, average_window_days: 30, person_folders: 211, generated_at: '2026-11-30T10:00:00Z' }

afterEach(() => fetchMock.mockReset())

describe('live landing figures', () => {
  it('asks the public endpoint without a sign-in and shows the four live figures', async () => {
    fetchMock.mockResolvedValue(full)
    render(<LiveStats />)
    const section = await screen.findByTestId('live-stats')
    expect(fetchMock).toHaveBeenCalledWith('/api/public/stats/', expect.objectContaining({ anonymous: true }))
    await waitFor(() => expect(section.textContent).toContain('12,480'))
    expect(section.textContent).toContain('15,312')
    expect(section.textContent).toContain('93.6%')
    expect(section.textContent).toContain('3.4s')
    expect(section.textContent).toContain('Photos processed')
    expect(section.textContent).not.toMatch(/99\.2|10000\+|internal testing/)
  })

  it('shows nothing when the figures cannot be loaded (never invented numbers)', async () => {
    fetchMock.mockRejectedValue(new Error('404'))
    const { container } = render(<LiveStats />)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await new Promise(r => setTimeout(r, 0))
    expect(container.innerHTML).toBe('')
  })

  it('refuses an answer of the wrong shape', () => {
    expect(readPublicStats({ images_processed: '12' })).toBeNull()
    expect(readPublicStats(null)).toBeNull()
    expect(readPublicStats({ ...full, face_detection_rate: 7 })?.face_detection_rate).toBeNull()
  })

  it('leaves out a figure the server has no value for and fills in with person folders', () => {
    const f = figuresFrom({ ...full, face_detection_rate: null, avg_processing_seconds: null })
    expect(f.map(x => x.key)).toEqual(['images', 'faces', 'folders'])
  })
})
