/**
 * Drawing a photo turned, straightened and cropped on a canvas, with the same order and maths as the server
 * (enhancement/geometry.py): an exact quarter turn, the straighten angle zoomed to the largest centred rectangle, then the crop.
 * The crop screen draws with it, and the compare views use it to frame the original exactly like a cropped edit.
 */
import { FULL_FRAME, frameSize, normalizeGeometry, type CropRect, type Geometry } from './cropGeometry'

/** Paint `image`, turned and straightened, showing `view` (fractions of the frame) over the whole `width` x `height` canvas. */
export function paintGeometry(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  geometry: Pick<Geometry, 'rotate' | 'straighten'>,
  view: CropRect,
  width: number,
  height: number,
): void {
  const frame = frameSize(image.naturalWidth, image.naturalHeight, geometry)
  const unit = width / (view.width * frame.width)                // canvas pixels per photo pixel
  // The view's centre, relative to the frame's centre, in photo pixels.
  const offsetX = (view.x + view.width / 2 - 0.5) * frame.width
  const offsetY = (view.y + view.height / 2 - 0.5) * frame.height
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, width, height)
  context.imageSmoothingQuality = 'high'
  context.translate(width / 2 - offsetX * unit, height / 2 - offsetY * unit)
  context.rotate(((geometry.rotate + geometry.straighten) * Math.PI) / 180)
  context.drawImage(image, (-image.naturalWidth * unit) / 2, (-image.naturalHeight * unit) / 2, image.naturalWidth * unit, image.naturalHeight * unit)
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('The photo could not be read.'))
    image.src = src
  })
}

/**
 * The photo at `src` with `geometry` applied, as a JPEG, or null when the geometry changes nothing.
 * Rejects when the browser cannot draw it; callers then show the photo as it is.
 */
export async function applyGeometry(src: string, geometry: Partial<Geometry> | null | undefined): Promise<Blob | null> {
  const normal = normalizeGeometry(geometry)
  if (!normal) return null
  const image = await loadImage(src)
  const frame = frameSize(image.naturalWidth, image.naturalHeight, normal)
  const view = normal.crop ?? FULL_FRAME
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(view.width * frame.width))
  canvas.height = Math.max(1, Math.round(view.height * frame.height))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot draw the photo.')
  paintGeometry(context, image, normal, view, canvas.width, canvas.height)
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('The photo could not be drawn.'))), 'image/jpeg', 0.92)
  })
}
