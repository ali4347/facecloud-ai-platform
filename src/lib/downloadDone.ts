/**
 * "A file was just handed to the browser." Every download in the app goes through saveBlob (or, for the few that hand over a
 * data address, calls announceDownload itself), so the user portal can react to a successful download in one place: the
 * one-time review card listens for it. Nothing is sent anywhere by this signal.
 */
export const DOWNLOAD_DONE_EVENT = 'facecloud:download-done'

export function announceDownload(): void {
  try {
    window.dispatchEvent(new Event(DOWNLOAD_DONE_EVENT))
  } catch {
    // No window (a test without a DOM): nothing listens anyway.
  }
}
