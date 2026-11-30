import { announceDownload } from './downloadDone'

/** Hand downloaded bytes to the browser as a file, then let go of the temporary address. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
  announceDownload()
}
