import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

/* ── Every API the editor and the enhanced-version card call, mocked ── */
vi.mock('../lib/api/config', () => ({ API_URL: 'http://api.test', USE_API: true }))

const applyGeometry = vi.fn()
vi.mock('../lib/geometryCanvas', async importOriginal => ({
  ...(await importOriginal<object>()),
  applyGeometry: (...a: unknown[]) => applyGeometry(...a),
}))

const getImage = vi.fn()
const getImageThumbnail = vi.fn()
vi.mock('../lib/api/images', async importOriginal => ({
  ...(await importOriginal<object>()),
  getImage: (...a: unknown[]) => getImage(...a),
  getImageThumbnail: (...a: unknown[]) => getImageThumbnail(...a),
}))

const getEnhancementResult = vi.fn()
const downloadEnhanced = vi.fn()
vi.mock('../lib/api/enhancements', async importOriginal => ({
  ...(await importOriginal<object>()),
  getEnhancementResult: (...a: unknown[]) => getEnhancementResult(...a),
  downloadEnhanced: (...a: unknown[]) => downloadEnhanced(...a),
}))

const getEditorConfiguration = vi.fn()
const listEdits = vi.fn()
const createPreview = vi.fn()
const fetchPreviewImage = vi.fn()
const downloadEdit = vi.fn()
vi.mock('../lib/api/editor', async importOriginal => ({
  ...(await importOriginal<object>()),
  getEditorConfiguration: (...a: unknown[]) => getEditorConfiguration(...a),
  listEdits: (...a: unknown[]) => listEdits(...a),
  createPreview: (...a: unknown[]) => createPreview(...a),
  fetchPreviewImage: (...a: unknown[]) => fetchPreviewImage(...a),
  downloadEdit: (...a: unknown[]) => downloadEdit(...a),
}))

import { useGeometryApplied } from '../lib/useGeometryApplied'
import { CropEditor } from '../components/features/CropEditor'
import { EnhancedVersionCard } from '../components/features/EnhancedVersionCard'
import PhotoEditor from '../pages/user/PhotoEditor'
import type { ImageListItem } from '../lib/api/images'

/* Object URLs that can be told apart, and a record of which were let go. */
let made = 0
const revoked: string[] = []
const realCreate = URL.createObjectURL
const realRevoke = URL.revokeObjectURL

beforeEach(() => {
  made = 0
  revoked.length = 0
  URL.createObjectURL = vi.fn(() => `blob:made-${++made}`) as unknown as typeof URL.createObjectURL
  URL.revokeObjectURL = vi.fn((url: string) => { revoked.push(url) }) as unknown as typeof URL.revokeObjectURL
  for (const mock of [applyGeometry, getImage, getImageThumbnail, getEnhancementResult, downloadEnhanced, getEditorConfiguration, listEdits, createPreview, fetchPreviewImage, downloadEdit]) mock.mockReset()
})

afterEach(() => {
  URL.createObjectURL = realCreate
  URL.revokeObjectURL = realRevoke
})

const CROP = { rotate: 90 as const, straighten: 0, crop: { x: 0.1, y: 0.2, width: 0.5, height: 0.5 } }

describe('the original framed like a cropped edit', () => {
  it('is the original itself when the edit has no crop or turn (exactly as before)', () => {
    const { result } = renderHook(() => useGeometryApplied('blob:original', null))
    expect(result.current).toBe('blob:original')
    expect(applyGeometry).not.toHaveBeenCalled()
  })

  it('is a drawn copy with the same geometry, and that copy is let go afterwards', async () => {
    applyGeometry.mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }))
    const { result, unmount } = renderHook(() => useGeometryApplied('blob:original', CROP))
    expect(result.current).toBeNull()                                  // not the uncut original while it is drawn
    await waitFor(() => expect(result.current).toBe('blob:made-1'))
    expect(applyGeometry).toHaveBeenCalledWith('blob:original', CROP)
    unmount()
    expect(revoked).toContain('blob:made-1')
  })

  it('falls back to the original when the browser cannot draw it', async () => {
    applyGeometry.mockRejectedValue(new Error('no canvas'))
    const { result } = renderHook(() => useGeometryApplied('blob:original', CROP))
    await waitFor(() => expect(result.current).toBe('blob:original'))
  })
})

describe('the enhanced-version slider', () => {
  const image = { id: 7, original_name: 'portrait.jpg', latest_enhancement: { id: 70 } } as unknown as ImageListItem
  const completed = { id: 70, status: 'completed', output_format: 'jpeg', requested_style: 'natural', applied_level: 'auto', applied_stages: ['x'] }

  it('compares a cropped edit with the original cut the same way', async () => {
    getEnhancementResult.mockResolvedValue(completed)
    getImageThumbnail.mockResolvedValue(new Blob(['original']))
    listEdits.mockResolvedValue([{ id: 9, is_current: true, status: 'completed', requested_adjustments: { brightness: 10, geometry: CROP } }])
    downloadEdit.mockResolvedValue(new Blob(['edit']))
    applyGeometry.mockResolvedValue(new Blob(['framed original']))
    render(<MemoryRouter><EnhancedVersionCard image={image} onChanged={() => {}} /></MemoryRouter>)
    await waitFor(() => expect(applyGeometry).toHaveBeenCalledWith(expect.stringMatching(/^blob:made-/), CROP))
    const before = await screen.findByAltText(/before|original/i)
    expect(before.getAttribute('src')).toBe('blob:made-3')            // 1 = edit, 2 = original, 3 = the framed original
  })

  it('shows the plain original for an edit without a crop', async () => {
    getEnhancementResult.mockResolvedValue(completed)
    getImageThumbnail.mockResolvedValue(new Blob(['original']))
    listEdits.mockResolvedValue([{ id: 9, is_current: true, status: 'completed', requested_adjustments: { brightness: 10 } }])
    downloadEdit.mockResolvedValue(new Blob(['edit']))
    render(<MemoryRouter><EnhancedVersionCard image={image} onChanged={() => {}} /></MemoryRouter>)
    const before = await screen.findByAltText(/before|original/i)
    expect(before.getAttribute('src')).toBe('blob:made-2')
    expect(applyGeometry).not.toHaveBeenCalled()
  })
})

describe('the crop screen canvas', () => {
  const draws = vi.fn()
  let restore: (() => void) | null = null

  beforeEach(() => {
    draws.mockReset()
    const context = {
      setTransform: vi.fn(), clearRect: vi.fn(), translate: vi.fn(), rotate: vi.fn(), drawImage: draws, imageSmoothingQuality: 'low',
    }
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
    class LoadedImage {
      naturalWidth = 400
      naturalHeight = 300
      onload: (() => void) | null = null
      set src(_value: string) { setTimeout(() => this.onload?.(), 0) }
    }
    class SizedObserver {
      callback: ResizeObserverCallback
      constructor(callback: ResizeObserverCallback) { this.callback = callback }
      observe() { this.callback([{ contentRect: { width: 400, height: 300 } } as ResizeObserverEntry], this as unknown as ResizeObserver) }
      disconnect() {}
      unobserve() {}
    }
    const realImage = window.Image
    const realObserver = window.ResizeObserver
    window.Image = LoadedImage as unknown as typeof Image
    window.ResizeObserver = SizedObserver as unknown as typeof ResizeObserver
    restore = () => { window.Image = realImage; window.ResizeObserver = realObserver; getContext.mockRestore() }
  })

  afterEach(() => { restore?.() })

  it('does not redraw the photo while the crop box is dragged', async () => {
    const geometry = { rotate: 0 as const, straighten: 0, crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 } }
    const { rerender } = render(<CropEditor src="blob:photo" geometry={geometry} editing onCrop={() => {}} alt="Your photo" />)
    await waitFor(() => expect(draws).toHaveBeenCalled())
    const before = draws.mock.calls.length
    // What a drag does: a new geometry object with a new crop, on every pointer move.
    for (let step = 1; step <= 5; step += 1) {
      rerender(<CropEditor src="blob:photo" geometry={{ ...geometry, crop: { ...geometry.crop, x: 0.1 + step * 0.02 } }} editing onCrop={() => {}} alt="Your photo" />)
    }
    expect(draws.mock.calls.length).toBe(before)
    // A real change of the picture (a turn) still redraws.
    rerender(<CropEditor src="blob:photo" geometry={{ ...geometry, rotate: 90 }} editing onCrop={() => {}} alt="Your photo" />)
    expect(draws.mock.calls.length).toBeGreaterThan(before)
  })

  it('ignores a second finger while a drag is in progress', async () => {
    const onCrop = vi.fn()
    const geometry = { rotate: 0 as const, straighten: 0, crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 } }
    render(<CropEditor src="blob:photo" geometry={geometry} editing onCrop={onCrop} alt="Your photo" />)
    const area = await screen.findByRole('group')
    fireEvent.pointerDown(area, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerDown(area, { pointerId: 2, clientX: 300, clientY: 300 })
    fireEvent.pointerMove(area, { pointerId: 2, clientX: 350, clientY: 350 })
    expect(onCrop).not.toHaveBeenCalled()
  })

  it('Shift with an arrow key resizes the box; an arrow key alone moves it', async () => {
    const onCrop = vi.fn()
    const geometry = { rotate: 0 as const, straighten: 0, crop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 } }
    render(<CropEditor src="blob:photo" geometry={geometry} editing onCrop={onCrop} alt="Your photo" />)
    const area = await screen.findByRole('group')
    fireEvent.keyDown(area, { key: 'ArrowRight', shiftKey: true })
    expect(onCrop.mock.calls[0][0].width).toBeCloseTo(0.51, 6)
    expect(onCrop.mock.calls[0][0].x).toBeCloseTo(0.1, 6)
    fireEvent.keyDown(area, { key: 'ArrowRight' })
    expect(onCrop.mock.calls[1][0].x).toBeCloseTo(0.11, 6)
    expect(onCrop.mock.calls[1][0].width).toBeCloseTo(0.5, 6)
  })
})

describe('the photo editor and the server it talks to', () => {
  const photo = { id: 7, original_name: 'portrait.jpg', latest_enhancement: { id: 70 } }
  const result = { id: 70, status: 'completed' }
  const controls = { brightness: { label: 'Brightness', minimum: -100, maximum: 100, step: 1, neutral: 0, model_backed: false, available: true, description: '' } }
  const baseConfig = { controls, neutral_settings: { brightness: 0 }, intents: ['auto'], preview: { default_edge: 1024, max_edge: 2048 } }

  const openEditor = () => render(
    <MemoryRouter initialEntries={['/dashboard/images/7/edit']}>
      <Routes><Route path="/dashboard/images/:id/edit" element={<PhotoEditor />} /></Routes>
    </MemoryRouter>,
  )

  beforeEach(() => {
    getImage.mockResolvedValue(photo)
    getImageThumbnail.mockResolvedValue(new Blob(['original']))
    getEnhancementResult.mockResolvedValue(result)
    listEdits.mockResolvedValue([])
    fetchPreviewImage.mockResolvedValue(new Blob(['preview']))
    applyGeometry.mockResolvedValue(new Blob(['framed original']))
  })

  it('hides Crop & rotate on a server without the crop feature', async () => {
    getEditorConfiguration.mockResolvedValue(baseConfig)
    createPreview.mockResolvedValue({ id: 1, source_version: 'v', requested_adjustments: { brightness: 0 }, applied_adjustments: {}, width: 400, height: 300 })
    openEditor()
    await screen.findByAltText('Preview of your edit')
    expect(screen.queryByText('Crop & rotate')).toBeNull()
  })

  it('never takes an uncut preview for the crop (a server that ignored the geometry)', async () => {
    getEditorConfiguration.mockResolvedValue({ ...baseConfig, geometry: { straighten: { minimum: -45, maximum: 45 } } })
    // The server renders every preview without geometry, whatever was asked.
    createPreview.mockImplementation(async () => ({ id: 1, source_version: 'v', requested_adjustments: { brightness: 0 }, applied_adjustments: {}, width: 400, height: 300 }))
    openEditor()
    await screen.findByAltText('Preview of your edit')
    fireEvent.click(screen.getByRole('button', { name: 'Crop & rotate' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Square' }))
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Done/ })) })
    await waitFor(() => expect(createPreview).toHaveBeenLastCalledWith(70, expect.objectContaining({ geometry: expect.objectContaining({ crop: expect.any(Object) }) })))
    await waitFor(() => expect(screen.queryByText('Updating')).toBeNull())
    // The uncut picture is not shown as if it were the crop: the page keeps the crop drawn on the page instead.
    expect(screen.queryByAltText('Preview of your edit')).toBeNull()
  })
})
