import { useEffect, useState } from 'react'
import { geometryKey, isNeutralGeometry, type Geometry } from './cropGeometry'
import { applyGeometry } from './geometryCanvas'

/**
 * `src` framed like an edit with `geometry` (cropped, turned, straightened), so a before/after comparison lines up.
 *
 * - No geometry: `src` itself, exactly as before the crop feature.
 * - With geometry: a drawn copy, or null while it is being drawn. The copy's address is revoked when it is replaced or the
 *   component goes away.
 * - If the browser cannot draw it: `src` as it is, rather than no picture.
 */
export function useGeometryApplied(src: string | null, geometry: Partial<Geometry> | null | undefined): string | null {
  const key = geometryKey(geometry)
  const neutral = isNeutralGeometry(geometry)
  const [drawn, setDrawn] = useState<{ src: string; key: string; url: string } | null>(null)

  useEffect(() => {
    if (!src || neutral) return
    let live = true
    let made: string | null = null
    applyGeometry(src, JSON.parse(key) as Geometry)
      .then(blob => {
        if (!live) return
        if (!blob) { setDrawn({ src, key, url: src }); return }
        made = URL.createObjectURL(blob)
        setDrawn({ src, key, url: made })
      })
      .catch(() => { if (live) setDrawn({ src, key, url: src }) })
    return () => {
      live = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [src, key, neutral])

  if (!src) return null
  if (neutral) return src
  return drawn && drawn.src === src && drawn.key === key ? drawn.url : null
}
