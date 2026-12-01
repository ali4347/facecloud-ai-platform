import { announceDownload } from './downloadDone'

export interface SaveBlobOptions {
  /**
   * Tell the app a photo download finished (the one-time review card listens for it). True by default; reports, CSV/PDF
   * files and data exports pass false, so the card is only ever asked after a real photo download.
   */
  announce?: boolean
}

/** Hand downloaded bytes to the browser as a file, then let go of the temporary address. */
export function saveBlob(blob: Blob, filename: string, { announce = true }: SaveBlobOptions = {}): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
  if (announce) announceDownload()
}
