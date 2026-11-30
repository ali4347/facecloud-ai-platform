import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { dragCrop, frameSize, FULL_FRAME, type CropRect, type Geometry, type Handle } from '../../lib/cropGeometry'

interface Props {
  /** The photo before any crop or turn (the tone preview rendered without geometry). */
  src: string
  geometry: Geometry
  onCrop?: (crop: CropRect) => void
  /** Width fraction / height fraction the crop keeps; null is free. */
  ratio?: number | null
  /** True shows the whole frame with the crop box; false shows only the cropped part (a live stand-in for the server preview). */
  editing: boolean
  /** A fine grid over the frame, while the straighten slider moves. */
  straightening?: boolean
  alt: string
}

const SIDES: Handle[] = ['n', 's', 'e', 'w']
const CORNERS: Handle[] = ['nw', 'ne', 'sw', 'se']
const CURSORS: Record<Handle, string> = {
  move: 'cursor-move', n: 'cursor-ns-resize', s: 'cursor-ns-resize', e: 'cursor-ew-resize', w: 'cursor-ew-resize',
  nw: 'cursor-nwse-resize', se: 'cursor-nwse-resize', ne: 'cursor-nesw-resize', sw: 'cursor-nesw-resize',
}

function handleStyle(handle: Handle): CSSProperties {
  const edge = '-7px'
  const style: CSSProperties = { position: 'absolute' }
  if (handle.includes('n')) style.top = edge
  if (handle.includes('s')) style.bottom = edge
  if (handle.includes('w')) style.left = edge
  if (handle.includes('e')) style.right = edge
  if (handle === 'n' || handle === 's') { style.left = 'calc(50% - 16px)'; style.width = 32; style.height = 14 }
  else if (handle === 'e' || handle === 'w') { style.top = 'calc(50% - 16px)'; style.width = 14; style.height = 32 }
  else { style.width = 18; style.height = 18 }
  return style
}

/**
 * The photo turned and straightened on a canvas, exactly as the server will (geometry.py), with a draggable crop box:
 * four sides, four corners and the box itself; mouse, pen and touch alike.
 */
export function CropEditor({ src, geometry, onCrop, ratio = null, editing, straightening = false, alt }: Props) {
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [dragging, setDragging] = useState(false)
  const box = useRef<HTMLDivElement | null>(null)
  const canvas = useRef<HTMLCanvasElement | null>(null)
  const drag = useRef<{ handle: Handle; start: CropRect; x: number; y: number; width: number; height: number } | null>(null)

  useEffect(() => {
    let live = true
    const next = new Image()
    next.onload = () => { if (live) setImage(next) }
    next.src = src
    return () => { live = false }
  }, [src])

  useEffect(() => {
    const element = box.current
    if (!element) return
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(element)
    return () => observer.disconnect()
  }, [image])

  const crop = geometry.crop ?? FULL_FRAME
  const frame = image ? frameSize(image.naturalWidth, image.naturalHeight, geometry) : null
  // What the canvas shows: the whole frame while editing, only the crop otherwise.
  const view = editing ? FULL_FRAME : crop
  const viewWidth = frame ? view.width * frame.width : 1
  const viewHeight = frame ? view.height * frame.height : 1

  useEffect(() => {
    const element = canvas.current
    if (!element || !image || !frame || size.width === 0) return
    const ratioPx = window.devicePixelRatio || 1
    element.width = Math.round(size.width * ratioPx)
    element.height = Math.round(size.height * ratioPx)
    const context = element.getContext('2d')
    if (!context) return
    const unit = element.width / viewWidth                    // canvas pixels per photo pixel
    // The view's centre, relative to the frame's centre, in photo pixels.
    const offsetX = (view.x + view.width / 2 - 0.5) * frame.width
    const offsetY = (view.y + view.height / 2 - 0.5) * frame.height
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, element.width, element.height)
    context.imageSmoothingQuality = 'high'
    context.translate(element.width / 2 - offsetX * unit, element.height / 2 - offsetY * unit)
    context.rotate(((geometry.rotate + geometry.straighten) * Math.PI) / 180)
    context.drawImage(image, (-image.naturalWidth * unit) / 2, (-image.naturalHeight * unit) / 2, image.naturalWidth * unit, image.naturalHeight * unit)
  }, [image, frame, size, view.x, view.y, view.width, view.height, viewWidth, geometry.rotate, geometry.straighten])

  if (!image || !frame) {
    return <div className="min-h-[320px] flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-ink-faint" /></div>
  }

  const begin = (handle: Handle) => (event: PointerEvent<HTMLElement>) => {
    if (!onCrop || !box.current) return
    event.preventDefault()
    event.stopPropagation()
    const rect = box.current.getBoundingClientRect()
    drag.current = { handle, start: crop, x: event.clientX, y: event.clientY, width: rect.width, height: rect.height }
    box.current.setPointerCapture(event.pointerId)
    setDragging(true)
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || !onCrop) return
    onCrop(dragCrop(current.start, current.handle, (event.clientX - current.x) / current.width, (event.clientY - current.y) / current.height, ratio))
  }
  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    drag.current = null
    setDragging(false)
    if (box.current?.hasPointerCapture(event.pointerId)) box.current.releasePointerCapture(event.pointerId)
  }
  const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onCrop) return
    const step = event.shiftKey ? 0.05 : 0.01
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const delta = moves[event.key]
    if (!delta) return
    event.preventDefault()
    onCrop(dragCrop(crop, 'move', delta[0], delta[1], ratio))
  }

  const percent = (value: number) => `${value * 100}%`
  const thirds = 'linear-gradient(to right, transparent calc(33.33% - 0.5px), rgba(255,255,255,0.6) calc(33.33% - 0.5px), rgba(255,255,255,0.6) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgba(255,255,255,0.6) calc(66.66% - 0.5px), rgba(255,255,255,0.6) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px)), linear-gradient(to bottom, transparent calc(33.33% - 0.5px), rgba(255,255,255,0.6) calc(33.33% - 0.5px), rgba(255,255,255,0.6) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgba(255,255,255,0.6) calc(66.66% - 0.5px), rgba(255,255,255,0.6) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px))'
  const fineGrid = 'repeating-linear-gradient(to right, rgba(255,255,255,0.35) 0 1px, transparent 1px 10%), repeating-linear-gradient(to bottom, rgba(255,255,255,0.35) 0 1px, transparent 1px 10%)'

  return (
    <div
      ref={box}
      className="relative mx-auto overflow-hidden select-none touch-none"
      style={{ aspectRatio: `${viewWidth} / ${viewHeight}`, width: `min(100%, calc(70vh * ${viewWidth / viewHeight}))` }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end}
    >
      <canvas ref={canvas} role="img" aria-label={alt} className="absolute inset-0 w-full h-full" />
      {editing && straightening && <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ backgroundImage: fineGrid }} />}
      {editing && onCrop && (
        <div
          role="group" aria-label="Crop area. Drag to move, drag the edges or corners to resize; arrow keys move it." tabIndex={0}
          onKeyDown={nudge} onPointerDown={begin('move')}
          className={`absolute border-2 border-white outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${CURSORS.move}`}
          style={{
            left: percent(crop.x), top: percent(crop.y), width: percent(crop.width), height: percent(crop.height),
            boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
            backgroundImage: dragging ? thirds : undefined,
          }}
        >
          {SIDES.map(handle => (
            <span key={handle} aria-hidden onPointerDown={begin(handle)} style={handleStyle(handle)}
              className={`flex items-center justify-center ${CURSORS[handle]}`}>
              <span className={`block rounded-full bg-white shadow ${handle === 'n' || handle === 's' ? 'w-6 h-1' : 'w-1 h-6'}`} />
            </span>
          ))}
          {CORNERS.map(handle => (
            <span key={handle} aria-hidden onPointerDown={begin(handle)} style={handleStyle(handle)}
              className={`rounded-sm border-white ${CURSORS[handle]} ${handle.includes('n') ? 'border-t-4' : 'border-b-4'} ${handle.includes('w') ? 'border-l-4' : 'border-r-4'}`} />
          ))}
        </div>
      )}
    </div>
  )
}
