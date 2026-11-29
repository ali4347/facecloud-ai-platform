import { useLocation } from 'react-router-dom'

/**
 * The organization pages (review queue, uploads, download and leave requests, reports, audit) serve two panels: the moderator
 * portal under /moderator and the organization owner's panel under /owner. A link inside one of those pages must stay in the
 * panel the person is using: the owner is signed in to the user portal, and a /moderator link would drop them on the
 * moderator sign-in page. Pages therefore build their links from the base of the current panel.
 */
export type PanelBase = '/owner' | '/moderator'

export const isOwnerPath = (pathname: string): boolean => pathname === '/owner' || pathname.startsWith('/owner/')

export function panelBaseFor(pathname: string): PanelBase {
  return isOwnerPath(pathname) ? '/owner' : '/moderator'
}

/** The base of the panel the page is shown in ("/owner" or "/moderator"). */
export function usePanelBase(): PanelBase {
  return panelBaseFor(useLocation().pathname)
}

/** A moderator-portal path ("/moderator/queue?x=1") moved into the given panel ("/owner/queue?x=1"). Other paths are untouched. */
export function inPanel(base: PanelBase, path: string): string {
  return base === '/owner' ? path.replace(/^\/moderator(?=[/?#]|$)/, '/owner') : path
}
