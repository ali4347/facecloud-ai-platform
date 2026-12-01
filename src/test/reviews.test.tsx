import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../lib/api/config', () => ({ API_URL: 'http://api.test', USE_API: true }))
const prompt = vi.fn()
const submit = vi.fn()
const dismiss = vi.fn()
const list = vi.fn()
vi.mock('../lib/api/reviews', async importOriginal => ({
  ...(await importOriginal<object>()),
  getReviewPrompt: (...a: unknown[]) => prompt(...a),
  submitReview: (...a: unknown[]) => submit(...a),
  dismissReview: (...a: unknown[]) => dismiss(...a),
  listAdminReviews: (...a: unknown[]) => list(...a),
}))

import { ReviewPromptHost } from '../components/reviews/ReviewPromptHost'
import Reviews from '../pages/admin/Reviews'
import { saveBlob } from '../lib/saveBlob'
import { DOWNLOAD_DONE_EVENT } from '../lib/downloadDone'
import { ApiError } from '../lib/api/client'

const download = () => act(() => { window.dispatchEvent(new Event(DOWNLOAD_DONE_EVENT)) })
const card = () => screen.findByText('How was FaceCloud?', {}, { timeout: 3000 })

beforeEach(() => {
  for (const mock of [prompt, submit, dismiss, list]) mock.mockReset()
  dismiss.mockResolvedValue({ id: 1, status: 'dismissed', rating: null, comment: '', source: 'download', created_at: '' })
})

describe('the one-time review card after a download', () => {
  it('saveBlob announces a finished download', () => {
    const heard = vi.fn()
    window.addEventListener(DOWNLOAD_DONE_EVENT, heard)
    saveBlob(new Blob(['x']), 'photo.jpg')
    window.removeEventListener(DOWNLOAD_DONE_EVENT, heard)
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('stays hidden until a download, then shows when the server says to ask', async () => {
    prompt.mockResolvedValue({ should_ask: true, eligible: true, status: 'not_asked' })
    render(<MemoryRouter><ReviewPromptHost /></MemoryRouter>)
    expect(screen.queryByText('How was FaceCloud?')).toBeNull()
    expect(prompt).not.toHaveBeenCalled()
    download()
    expect(await card()).toBeTruthy()
    expect(screen.getAllByRole('radio')).toHaveLength(5)
  })

  it('never shows when the server says no, and stops asking the server for the rest of the page', async () => {
    prompt.mockResolvedValue({ should_ask: false, eligible: true, status: 'submitted' })
    render(<MemoryRouter><ReviewPromptHost /></MemoryRouter>)
    download()
    await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1))
    download()
    download()
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(screen.queryByText('How was FaceCloud?')).toBeNull()
  })

  it('sends the stars and the comment, then says thank you', async () => {
    prompt.mockResolvedValue({ should_ask: true, eligible: true, status: 'not_asked' })
    submit.mockResolvedValue({ id: 4, status: 'submitted', rating: 4, comment: 'Great', source: 'download', created_at: '' })
    render(<MemoryRouter><ReviewPromptHost /></MemoryRouter>)
    download()
    await card()
    const send = screen.getByRole('button', { name: 'Send review' }) as HTMLButtonElement
    expect(send.disabled).toBe(true)                                   // a rating is required
    fireEvent.click(screen.getByRole('radio', { name: '4 stars' }))
    expect(screen.getByText('Very good')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText(/What did you like/), { target: { value: '  Great results  ' } })
    fireEvent.click(send)
    expect(await screen.findByText('Thank you!')).toBeTruthy()
    expect(submit).toHaveBeenCalledWith(4, 'Great results')
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0])
    expect(screen.queryByText('Thank you!')).toBeNull()
    expect(dismiss).not.toHaveBeenCalled()                             // closing the thank-you is not a dismissal
  })

  it('"Not now" closes it for good (the server records a dismissal)', async () => {
    prompt.mockResolvedValue({ should_ask: true, eligible: true, status: 'not_asked' })
    render(<MemoryRouter><ReviewPromptHost /></MemoryRouter>)
    download()
    await card()
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
    expect(screen.queryByText('How was FaceCloud?')).toBeNull()
    expect(dismiss).toHaveBeenCalledTimes(1)
    download()
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(prompt).toHaveBeenCalledTimes(1)
  })

  it('the X button counts as "Not now" too', async () => {
    prompt.mockResolvedValue({ should_ask: true, eligible: true, status: 'not_asked' })
    render(<MemoryRouter><ReviewPromptHost /></MemoryRouter>)
    download()
    await card()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(dismiss).toHaveBeenCalledTimes(1)
  })

  it('an error keeps the card open with the message; an "already answered" reply just thanks', async () => {
    prompt.mockResolvedValue({ should_ask: true, eligible: true, status: 'not_asked' })
    submit.mockRejectedValueOnce(new Error('Network down'))
    render(<MemoryRouter><ReviewPromptHost /></MemoryRouter>)
    download()
    await card()
    fireEvent.click(screen.getByRole('radio', { name: '5 stars' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send review' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Network down')
    submit.mockRejectedValueOnce(new ApiError(409, 'You have already answered this question.', { status: 'submitted' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send review' }))
    expect(await screen.findByText('Thank you!')).toBeTruthy()
  })

  it('an "already answered" reply for a dismissed card does not pretend the review was sent', async () => {
    prompt.mockResolvedValue({ should_ask: true, eligible: true, status: 'not_asked' })
    submit.mockRejectedValueOnce(new ApiError(409, 'You have already answered this question.', { status: 'dismissed' }))
    render(<MemoryRouter><ReviewPromptHost /></MemoryRouter>)
    download()
    await card()
    fireEvent.click(screen.getByRole('radio', { name: '3 stars' }))
    fireEvent.click(screen.getByRole('button', { name: 'Send review' }))
    expect(await screen.findByText('Already answered')).toBeTruthy()
    expect(screen.queryByText('Thank you!')).toBeNull()
  })

  it('reports, CSV/PDF files and data exports do not announce a download', () => {
    const heard = vi.fn()
    window.addEventListener(DOWNLOAD_DONE_EVENT, heard)
    saveBlob(new Blob(['a,b']), 'facecloud-comparison-1.csv', { announce: false })
    window.removeEventListener(DOWNLOAD_DONE_EVENT, heard)
    expect(heard).not.toHaveBeenCalled()
  })

  it('two quick downloads ask the server once and show one card', async () => {
    prompt.mockResolvedValue({ should_ask: true, eligible: true, status: 'not_asked' })
    render(<MemoryRouter><ReviewPromptHost /></MemoryRouter>)
    download()
    download()
    await card()
    expect(prompt).toHaveBeenCalledTimes(1)
    expect(screen.getAllByText('How was FaceCloud?')).toHaveLength(1)
  })

  it('a "Not now" that cannot reach the server is remembered in this tab and retried on the next download', async () => {
    sessionStorage.clear()
    prompt.mockResolvedValue({ should_ask: true, eligible: true, status: 'not_asked' })
    dismiss.mockRejectedValue(new Error('offline'))
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const first = render(<MemoryRouter><ReviewPromptHost /></MemoryRouter>)
      download()
      await card()
      fireEvent.click(screen.getByRole('button', { name: 'Not now' }))
      await act(async () => { await vi.advanceTimersByTimeAsync(3500) })
      expect(dismiss).toHaveBeenCalledTimes(2)
      expect(sessionStorage.getItem('facecloud.review.pendingDismiss')).toBe('1')
      first.unmount()
      // A reload of the tab: the card is not asked again, the dismissal is sent instead.
      dismiss.mockReset()
      dismiss.mockResolvedValue({ id: 1, status: 'dismissed', rating: null, comment: '', source: 'download', created_at: '' })
      render(<MemoryRouter><ReviewPromptHost /></MemoryRouter>)
      download()
      await waitFor(() => expect(dismiss).toHaveBeenCalledTimes(1))
      expect(prompt).toHaveBeenCalledTimes(1)
      await waitFor(() => expect(sessionStorage.getItem('facecloud.review.pendingDismiss')).toBeNull())
    } finally {
      vi.useRealTimers()
      sessionStorage.clear()
    }
  })
})

describe('the admin Reviews page', () => {
  const page = {
    count: 2,
    results: [
      { id: 2, rating: 5, comment: 'Brilliant', source: 'download', created_at: '2026-11-30T10:00:00Z', user_id: 1, username: 'amina', email: 'amina@example.com', full_name: 'Amina Khan' },
      { id: 1, rating: 2, comment: '', source: 'download', created_at: '2026-11-29T10:00:00Z', user_id: 2, username: 'bilal', email: 'bilal@example.com', full_name: 'bilal' },
    ],
    summary: { count: 2, average: 3.5, distribution: { 1: 0, 2: 1, 3: 0, 4: 0, 5: 1 }, dismissed: 3 },
  }

  it('shows the average, the distribution and every review with its author', async () => {
    list.mockResolvedValue(page)
    render(<MemoryRouter><Reviews /></MemoryRouter>)
    expect((await screen.findByTestId('review-average')).textContent).toContain('3.5')
    expect(screen.getByTestId('review-count-5').textContent).toBe('1')
    expect(screen.getByTestId('review-count-3').textContent).toBe('0')
    expect(screen.getByText('3 closed without rating')).toBeTruthy()
    expect(screen.getByText('Amina Khan')).toBeTruthy()
    expect(screen.getByText('Brilliant')).toBeTruthy()
    expect(screen.getByText('bilal')).toBeTruthy()
    expect(screen.getByText('No comment.')).toBeTruthy()
  })

  it('filters by stars', async () => {
    list.mockResolvedValue(page)
    render(<MemoryRouter><Reviews /></MemoryRouter>)
    await screen.findByText('Brilliant')
    fireEvent.click(screen.getByRole('button', { name: '5 stars' }))
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ rating: 5, limit: 20, offset: 0 }, expect.anything()))
  })

  it('says so when there are no reviews yet', async () => {
    list.mockResolvedValue({ count: 0, results: [], summary: { count: 0, average: null, distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, dismissed: 0 } })
    render(<MemoryRouter><Reviews /></MemoryRouter>)
    expect(await screen.findByText(/No reviews yet/)).toBeTruthy()
    expect(screen.getByTestId('review-average').textContent).toContain('—')
  })
})
