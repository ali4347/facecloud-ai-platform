import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { dragCrop, frameSize, FULL_FRAME, type CropRect, type Geometry, type Handle } from '../../lib/cropGeometry'
import { paintGeometry } from '../../lib/geometryCanvas'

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
  const drag = useRef<{ pointer: number; handle: Handle; start: CropRect; x: number; y: number; width: number; height: number } | null>(null)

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

  /* Redraw only when what the canvas shows changes. Dragging the crop box while editing changes none of these, so a drag
     never resizes the canvas or redraws the photo (`frame` is a new object every render, so it is not a dependency). */
  const { x: viewX, y: viewY, width: viewW, height: viewH } = view
  useEffect(() => {
    const element = canvas.current
    if (!element || !image || size.width === 0) return
    const ratioPx = window.devicePixelRatio || 1
    element.width = Math.round(size.width * ratioPx)
    element.height = Math.round(size.height * ratioPx)
    const context = element.getContext('2d')
    if (!context) return
    paintGeometry(context, image, { rotate: geometry.rotate, straighten: geometry.straighten },
      { x: viewX, y: viewY, width: viewW, height: viewH }, element.width, element.height)
  }, [image, size.width, size.height, viewX, viewY, viewW, viewH, geometry.rotate, geometry.straighten])

  if (!image || !frame) {
    return <div className="min-h-[320px] flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-ink-faint" /></div>
  }

  const begin = (handle: Handle) => (event: PointerEvent<HTMLElement>) => {
    if (!onCrop || !box.current) return
    event.preventDefault()
    event.stopPropagation()
    if (drag.current) return                                     // a second finger does not take over the drag in progress
    const rect = box.current.getBoundingClientRect()
    drag.current = { pointer: event.pointerId, handle, start: crop, x: event.clientX, y: event.clientY, width: rect.width, height: rect.height }
    box.current.setPointerCapture?.(event.pointerId)
    setDragging(true)
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || !onCrop || event.pointerId !== current.pointer) return
    onCrop(dragCrop(current.start, current.handle, (event.clientX - current.x) / current.width, (event.clientY - current.y) / current.height, ratio))
  }
  /* The drag ends on release, cancel, or when the browser takes the pointer away (lostpointercapture). */
  const end = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || event.pointerId !== current.pointer) return
    drag.current = null
    setDragging(false)
    if (box.current?.hasPointerCapture?.(event.pointerId)) box.current.releasePointerCapture(event.pointerId)
  }
  /* Arrow keys move the box; Shift + arrow keys resize it (right/down grow it, left/up shrink it). */
  const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!onCrop) return
    const step = 0.01
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const delta = moves[event.key]
    if (!delta) return
    event.preventDefault()
    if (event.shiftKey) {
      const handle: Handle = delta[0] !== 0 ? 'e' : 's'
      onCrop(dragCrop(crop, handle, delta[0], delta[1], ratio))
    } else {
      onCrop(dragCrop(crop, 'move', delta[0], delta[1], ratio))
    }
  }

  const percent = (value: number) => `${value * 100}%`
  const thirds = 'linear-gradient(to right, transparent calc(33.33% - 0.5px), rgba(255,255,255,0.6) calc(33.33% - 0.5px), rgba(255,255,255,0.6) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgba(255,255,255,0.6) calc(66.66% - 0.5px), rgba(255,255,255,0.6) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px)), linear-gradient(to bottom, transparent calc(33.33% - 0.5px), rgba(255,255,255,0.6) calc(33.33% - 0.5px), rgba(255,255,255,0.6) calc(33.33% + 0.5px), transparent calc(33.33% + 0.5px), transparent calc(66.66% - 0.5px), rgba(255,255,255,0.6) calc(66.66% - 0.5px), rgba(255,255,255,0.6) calc(66.66% + 0.5px), transparent calc(66.66% + 0.5px))'
  const fineGrid = 'repeating-linear-gradient(to right, rgba(255,255,255,0.35) 0 1px, transparent 1px 10%), repeating-linear-gradient(to bottom, rgba(255,255,255,0.35) 0 1px, transparent 1px 10%)'

  return (
    <div
      ref={box}
      className={`relative mx-auto overflow-hidden select-none ${editing ? 'touch-none' : ''}`}
      style={{ aspectRatio: `${viewWidth} / ${viewHeight}`, width: `min(100%, calc(70vh * ${viewWidth / viewHeight}))` }}
      onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
    >
      <canvas ref={canvas} role="img" aria-label={alt} className="absolute inset-0 w-full h-full" />
      {editing && straightening && <div aria-hidden className="absolute inset-0 pointer-events-none" style={{ backgroundImage: fineGrid }} />}
      {editing && onCrop && (
        <div
          role="group" aria-label="Crop area. Drag to move, drag the edges or corners to resize; arrow keys move it, Shift with arrow keys resizes it." tabIndex={0}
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
