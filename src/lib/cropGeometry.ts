/**
 * Crop, rotate and straighten: the same rules as the backend (enhancement/geometry.py).
 *
 * The order is: an exact quarter turn, then the straighten angle with a zoom to the largest centred rectangle of
 * the same shape (so no empty corner shows, as in Google Photos), then the crop, in 0-1 fractions of that frame.
 */

export type Rotation = 0 | 90 | 180 | 270

export interface CropRect { x: number; y: number; width: number; height: number }

export interface Geometry {
  /** Clockwise quarter turns. */
  rotate: Rotation
  /** Degrees, -45 to 45; positive turns the photo clockwise. */
  straighten: number
  /** Fractions of the frame after the turn and the straighten zoom; null is the whole frame. */
  crop: CropRect | null
}

export const NEUTRAL_GEOMETRY: Geometry = { rotate: 0, straighten: 0, crop: null }
export const FULL_FRAME: CropRect = { x: 0, y: 0, width: 1, height: 1 }
export const STRAIGHTEN_LIMIT = 45
/** The smallest crop side the editor lets a person drag to (the server accepts down to 2 %). */
export const MIN_CROP = 0.05

export type AspectId = 'free' | 'original' | '1:1' | '4:5' | '16:9' | '3:2'

export const ASPECTS: { id: AspectId; label: string; ratio: number | null }[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: 'original', label: 'Original', ratio: null },
  { id: '1:1', label: 'Square', ratio: 1 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '3:2', label: '3:2', ratio: 3 / 2 },
]

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high)
const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits

/** The geometry as the server stores it, or null when it changes nothing (what an old client would send). */
export function normalizeGeometry(geometry: Partial<Geometry> | null | undefined): Geometry | null {
  if (!geometry) return null
  const rotate = (((Number(geometry.rotate ?? 0) % 360) + 360) % 360) as Rotation
  const straighten = round(Number(geometry.straighten ?? 0), 3) || 0
  let crop: CropRect | null = geometry.crop
    ? { x: round(geometry.crop.x, 6), y: round(geometry.crop.y, 6), width: round(geometry.crop.width, 6), height: round(geometry.crop.height, 6) }
    : null
  if (crop && crop.x === 0 && crop.y === 0 && crop.width === 1 && crop.height === 1) crop = null
  if (rotate === 0 && straighten === 0 && crop === null) return null
  return { rotate, straighten, crop }
}

export const isNeutralGeometry = (geometry: Partial<Geometry> | null | undefined) => normalizeGeometry(geometry) === null

/** A stable text for comparing two geometries. */
export const geometryKey = (geometry: Partial<Geometry> | null | undefined) => JSON.stringify(normalizeGeometry(geometry))

/** How much a frame turned by `degrees` is zoomed so that no empty corner shows. */
export function straightenScale(width: number, height: number, degrees: number): number {
  const theta = (Math.abs(degrees) * Math.PI) / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  return Math.min(width / (width * cos + height * sin), height / (width * sin + height * cos))
}

/** The size of the frame the crop is a fraction of, for a photo of `width` x `height`. */
export function frameSize(width: number, height: number, geometry: Pick<Geometry, 'rotate' | 'straighten'>): { width: number; height: number } {
  const turned = geometry.rotate === 90 || geometry.rotate === 270 ? { width: height, height: width } : { width, height }
  const scale = geometry.straighten ? straightenScale(turned.width, turned.height, geometry.straighten) : 1
  return { width: turned.width * scale, height: turned.height * scale }
}

/** A width/height ratio in pixels expressed in frame fractions (width fraction / height fraction). */
export function fractionRatio(ratio: number, frameWidth: number, frameHeight: number): number {
  return (ratio * frameHeight) / frameWidth
}

/** The ratio (in frame fractions) an aspect preset locks to, or null for Free. Original is the frame's own shape. */
export function lockedRatio(aspect: AspectId, frameWidth: number, frameHeight: number): number | null {
  if (aspect === 'free') return null
  if (aspect === 'original') return 1
  const preset = ASPECTS.find(item => item.id === aspect)
  return preset?.ratio ? fractionRatio(preset.ratio, frameWidth, frameHeight) : null
}

/** The largest crop of `ratio` (frame fractions) that fits the frame, centred where `crop` is centred. */
export function fitAspect(crop: CropRect | null, ratio: number): CropRect {
  const current = crop ?? FULL_FRAME
  const cx = current.x + current.width / 2
  const cy = current.y + current.height / 2
  let width = Math.min(1, ratio)
  let height = width / ratio
  if (height > 1) { height = 1; width = ratio }
  return { x: clamp(cx - width / 2, 0, 1 - width), y: clamp(cy - height / 2, 0, 1 - height), width, height }
}

/** The crop after a quarter turn of the frame: `1` clockwise, `-1` counter-clockwise. */
export function rotateCrop(crop: CropRect | null, direction: 1 | -1): CropRect | null {
  if (!crop) return null
  return direction === 1
    ? { x: 1 - crop.y - crop.height, y: crop.x, width: crop.height, height: crop.width }
    : { x: crop.y, y: 1 - crop.x - crop.width, width: crop.height, height: crop.width }
}

export function turn(rotate: Rotation, direction: 1 | -1): Rotation {
  return ((((rotate + direction * 90) % 360) + 360) % 360) as Rotation
}

export type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

/**
 * The crop after dragging `handle` by (`dx`, `dy`) frame fractions from `start`.
 * `ratio` (width fraction / height fraction) keeps the shape; null is free. The crop never leaves the frame
 * and never gets smaller than `min` on a side.
 */
export function dragCrop(start: CropRect, handle: Handle, dx: number, dy: number, ratio: number | null, min = MIN_CROP): CropRect {
  const left = start.x
  const top = start.y
  const right = start.x + start.width
  const bottom = start.y + start.height
  if (handle === 'move') {
    return { ...start, x: clamp(left + dx, 0, 1 - start.width), y: clamp(top + dy, 0, 1 - start.height) }
  }
  const west = handle.includes('w')
  const east = handle.includes('e')
  const north = handle.includes('n')
  const south = handle.includes('s')

  if (ratio === null) {
    const newLeft = west ? clamp(left + dx, 0, right - min) : left
    const newRight = east ? clamp(right + dx, left + min, 1) : right
    const newTop = north ? clamp(top + dy, 0, bottom - min) : top
    const newBottom = south ? clamp(bottom + dy, top + min, 1) : bottom
    // An axis that was not dragged keeps its exact values (no rounding drift).
    return {
      x: newLeft, y: newTop,
      width: west || east ? newRight - newLeft : start.width,
      height: north || south ? newBottom - newTop : start.height,
    }
  }

  const minWidth = Math.max(min, min * ratio)
  if ((west || east) && (north || south)) {
    // A corner: the opposite corner stays put, the shape is kept.
    const fromX = east ? start.width + dx : start.width - dx
    const fromY = south ? start.height + dy : start.height - dy
    const room = Math.min(east ? 1 - left : right, (south ? 1 - top : bottom) * ratio)
    const width = clamp((fromX + fromY * ratio) / 2, Math.min(minWidth, room), room)
    const height = width / ratio
    return { x: east ? left : right - width, y: south ? top : bottom - height, width, height }
  }
  const cx = left + start.width / 2
  const cy = top + start.height / 2
  if (west || east) {
    // A left or right side: the other side stays put, the height follows about the centre.
    const room = Math.min(east ? 1 - left : right, 2 * Math.min(cy, 1 - cy) * ratio)
    const width = clamp(east ? start.width + dx : start.width - dx, Math.min(minWidth, room), room)
    const height = width / ratio
    return { x: east ? left : right - width, y: cy - height / 2, width, height }
  }
  // A top or bottom side.
  const room = Math.min(south ? 1 - top : bottom, (2 * Math.min(cx, 1 - cx)) / ratio)
  const height = clamp(south ? start.height + dy : start.height - dy, Math.min(minWidth / ratio, room), room)
  const width = height * ratio
  return { x: cx - width / 2, y: south ? top : bottom - height, width, height }
}

/** A short description for the versions list, e.g. "Cropped · Rotated 90° · Straightened 2.5°". */
export function describeGeometry(geometry: Partial<Geometry> | null | undefined): string {
  const normal = normalizeGeometry(geometry)
  if (!normal) return ''
  const parts: string[] = []
  if (normal.crop) parts.push('Cropped')
  if (normal.rotate) parts.push(`Rotated ${normal.rotate}°`)
  if (normal.straighten) parts.push(`Straightened ${normal.straighten > 0 ? '+' : ''}${normal.straighten}°`)
  return parts.join(' · ')
}
