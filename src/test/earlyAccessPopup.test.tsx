import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

// The landing page's early-access box: once the address is saved, a popup tells the visitor the activation link comes by e-mail.
vi.mock('../lib/api/config', () => ({ API_URL: 'http://api.test', USE_API: true }))
vi.mock('../lib/api/adminInbox', () => ({ submitEarlyAccess: vi.fn() }))

import { HeroSection } from '../components/public/HeroSection'
import { submitEarlyAccess } from '../lib/api/adminInbox'

const submit = vi.mocked(submitEarlyAccess)

function sendAddress(address = 'visitor@example.com') {
  render(<MemoryRouter><HeroSection /></MemoryRouter>)
  fireEvent.change(screen.getByLabelText('Your email for early access'), { target: { value: address } })
  fireEvent.click(screen.getByRole('button', { name: 'Request early access' }))
}

// jsdom has no IntersectionObserver; the hero's animated title asks for one.
vi.stubGlobal('IntersectionObserver', class { observe() {} unobserve() {} disconnect() {} takeRecords() { return [] } })

afterEach(() => submit.mockReset())

describe('early access popup', () => {
  it('appears after the address is saved and says the activation link will come soon', async () => {
    submit.mockResolvedValue({ status: 'registered', detail: 'ok' })
    sendAddress()
    const dialog = await screen.findByRole('dialog', { name: 'Request received' })
    expect(dialog.textContent).toContain('You will receive your activation link by email soon.')
    expect(submit).toHaveBeenCalledWith('visitor@example.com')
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('tells a visitor who is already on the list the same thing', async () => {
    submit.mockResolvedValue({ status: 'already_registered', detail: 'ok' })
    sendAddress()
    const dialog = await screen.findByRole('dialog', { name: 'Request received' })
    expect(dialog.textContent).toContain('already on our list')
  })

  it('does not appear when the address could not be saved', async () => {
    submit.mockRejectedValue(new Error('Enter a valid email address.'))
    sendAddress('someone@example.com')
    await screen.findByRole('alert')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
