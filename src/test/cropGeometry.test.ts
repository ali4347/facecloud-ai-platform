import { describe, expect, it } from 'vitest'
import {
  describeGeometry, dragCrop, fitAspect, frameSize, geometryKey, isNeutralGeometry, lockedRatio, MIN_CROP, normalizeGeometry,
  rotateCrop, straightenScale, turn,
} from '../lib/cropGeometry'

const inside = (crop: { x: number; y: number; width: number; height: number }) => {
  expect(crop.x).toBeGreaterThanOrEqual(-1e-9)
  expect(crop.y).toBeGreaterThanOrEqual(-1e-9)
  expect(crop.x + crop.width).toBeLessThanOrEqual(1 + 1e-9)
  expect(crop.y + crop.height).toBeLessThanOrEqual(1 + 1e-9)
}

describe('normalizeGeometry', () => {
  it('drops a geometry that changes nothing, so an untouched photo sends what an old client sent', () => {
    expect(normalizeGeometry(null)).toBeNull()
    expect(normalizeGeometry({ rotate: 0, straighten: 0, crop: { x: 0, y: 0, width: 1, height: 1 } })).toBeNull()
    expect(isNeutralGeometry({ rotate: 0, straighten: 0, crop: null })).toBe(true)
  })

  it('keeps a real change, rounded like the server stores it', () => {
    expect(normalizeGeometry({ rotate: 90, straighten: 1.23456, crop: null })).toEqual({ rotate: 90, straighten: 1.235, crop: null })
    expect(geometryKey({ rotate: 90, straighten: 0, crop: null })).toBe(geometryKey({ rotate: 90, straighten: 0.0, crop: null }))
  })
})

describe('frame and straighten', () => {
  it('zooms a turned photo so no empty corner shows, keeping its shape (as the server does)', () => {
    expect(straightenScale(400, 300, 0)).toBe(1)
    const frame = frameSize(400, 300, { rotate: 0, straighten: 7 })
    expect(frame.width / frame.height).toBeCloseTo(400 / 300, 6)
    // The same numbers enhancement/geometry.py gives (346 x 260 for 400 x 300 at 7 degrees).
    expect(Math.round(frame.width)).toBe(346)
    expect(Math.round(frame.height)).toBe(260)
  })

  it('swaps the sides on a quarter turn', () => {
    expect(frameSize(400, 300, { rotate: 90, straighten: 0 })).toEqual({ width: 300, height: 400 })
    expect(turn(0, -1)).toBe(270)
    expect(turn(270, 1)).toBe(0)
  })
})

describe('crop shapes', () => {
  it('locks Original to the frame and a pixel ratio to frame fractions', () => {
    expect(lockedRatio('free', 400, 300)).toBeNull()
    expect(lockedRatio('original', 400, 300)).toBe(1)
    expect(lockedRatio('1:1', 400, 300)).toBeCloseTo(0.75)
  })

  it('fits the largest crop of a shape inside the frame', () => {
    const square = fitAspect(null, 0.75)          // a square on a 400 x 300 photo
    expect(square.height).toBe(1)
    expect(square.width).toBeCloseTo(0.75)
    inside(square)
    inside(fitAspect({ x: 0.9, y: 0.9, width: 0.1, height: 0.1 }, 2))
  })

  it('turns the crop with the frame', () => {
    const crop = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 }
    expect(rotateCrop(crop, 1)).toEqual({ x: 1 - 0.2 - 0.4, y: 0.1, width: 0.4, height: 0.3 })
    const back = rotateCrop(rotateCrop(crop, 1), -1)!
    expect(back.x).toBeCloseTo(crop.x)
    expect(back.y).toBeCloseTo(crop.y)
  })
})

describe('dragCrop', () => {
  const start = { x: 0.2, y: 0.2, width: 0.5, height: 0.5 }

  it('moves the box without leaving the frame', () => {
    expect(dragCrop(start, 'move', 0.1, -0.1, null)).toEqual({ x: 0.30000000000000004, y: 0.1, width: 0.5, height: 0.5 })
    inside(dragCrop(start, 'move', 5, 5, null))
  })

  it('drags each side on its own when the shape is free', () => {
    const left = dragCrop(start, 'w', -0.1, 0, null)
    expect(left.x).toBeCloseTo(0.1)
    expect(left.width).toBeCloseTo(0.6)
    expect(left.height).toBe(0.5)
    const right = dragCrop(start, 'e', 1, 0, null)
    expect(right.x + right.width).toBeCloseTo(1)
    const tooSmall = dragCrop(start, 'n', 0, 1, null)
    expect(tooSmall.height).toBeCloseTo(MIN_CROP)
  })

  it('keeps the shape on corners and sides when it is locked, and stays inside', () => {
    for (const handle of ['nw', 'ne', 'sw', 'se', 'n', 's', 'e', 'w'] as const) {
      for (const [dx, dy] of [[0.3, 0.2], [-0.4, -0.1], [2, 2], [-2, -2]]) {
        const out = dragCrop(start, handle, dx, dy, 1)
        expect(out.width / out.height).toBeCloseTo(1, 6)
        inside(out)
        expect(out.width).toBeGreaterThan(0)
      }
    }
  })
})

describe('describeGeometry', () => {
  it('names what was done, for the versions list', () => {
    expect(describeGeometry(null)).toBe('')
    expect(describeGeometry({ rotate: 90, straighten: -2.5, crop: { x: 0, y: 0, width: 0.5, height: 1 } })).toBe('Cropped · Rotated 90° · Straightened -2.5°')
  })
})
