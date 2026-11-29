import { useEffect, type CSSProperties } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import {
  HardDrive, X, Building2, FileDown,
} from 'lucide-react'
import { memberNav, navByRole, ownerNav, userNav } from './navigation'
import { useOwnedOrganizations } from '../../lib/useOwnedOrganizations'
import { useApprovalOrganizations } from '../../lib/useApprovalOrganizations'
import { useMemberOrganizations } from '../../lib/useMemberOrganizations'
import { useModeratorOrganization } from '../../lib/moderationData'
import { AuthedImage } from '../ui/AuthedImage'
import { getOrgLogoBlob } from '../../lib/api/organizations'
import { cn } from '../../lib/utils'
import { useUserDashboard, formatBytes } from '../../lib/imageData'
import { FaceCloudLogo } from '../branding/FaceCloudLogo'
import { UserMenu } from '../ui/UserMenu'
import { useInboxUnread } from '../../lib/useInboxUnread'

interface SidebarProps {
  role: 'user' | 'admin' | 'moderator'
  /** The organization owner's panel, or an organization user's workspace: the user portal's session with their own menu. */
  panel?: 'owner' | 'member'
  collapsed?: boolean
  isOpen?: boolean
  onClose?: () => void
}


const memberConfig = {
  label: 'Organization Workspace',
  tagline: 'Upload for review; request downloads from your moderator',
  navLabel: 'Organization',
}

const ownerConfig = {
  label: 'Organization Owner Panel',
  tagline: 'Run your organization: users, moderator, reviews and requests',
  navLabel: 'Owner Tools',
}

const roleConfig = {
  user: {
    label: 'User Portal',
    tagline: 'Upload, enhance and organize your photos',
    navLabel: 'Image Tools',
  },
  admin: {
    label: 'Admin Panel',
    tagline: 'Monitor the platform, users and system health',
    navLabel: 'Admin Tools',
  },
  moderator: {
    label: 'Moderator Panel',
    tagline: 'Review flagged images and keep the queue moving',
    navLabel: 'Review Tools',
  },
}

const roleHome = {
  user: '/dashboard',
  admin: '/admin',
  moderator: '/moderator',
}


export function Sidebar({ role, panel, isOpen, onClose }: SidebarProps) {
  const owner = panel === 'owner'
  const member = panel === 'member'
  const location = useLocation()
  const inboxUnread = useInboxUnread(role === 'admin')          // contact messages and early-access addresses nobody has opened
  // A person who owns an organization also gets its management page, between Downloads and Settings.
  const { owned } = useOwnedOrganizations(role === 'user')
  const { team } = useModeratorOrganization(role === 'moderator')
  // A member of an organization that requires download approval also gets their requests, after Downloads.
  const { organizations: approvalOrgs } = useApprovalOrganizations(role === 'user')
  // A plain member also gets the organization page: it is where they ask to leave.
  const { organizations: memberOrgs } = useMemberOrganizations(role === 'user')
  const userExtras = [
    ...(approvalOrgs.length > 0 ? [{ label: 'Download Requests', icon: FileDown, to: '/dashboard/download-requests' }] : []),
    // An owner runs the organization from the Owner Panel; a member's organization page is where they ask to leave.
    ...(owned.length > 0 ? [{ label: 'Owner Panel', icon: Building2, to: '/owner' }] : memberOrgs.length > 0 ? [{ label: 'My Organization', icon: Building2, to: '/dashboard/organization' }] : []),
  ]
  const nav = owner ? ownerNav : member ? memberNav : role === 'user' && userExtras.length > 0
    ? [...userNav.slice(0, -1), ...userExtras, userNav[userNav.length - 1]]
    : navByRole[role]
  const cfg = owner ? ownerConfig : member ? memberConfig : roleConfig[role]
  const home = owner ? '/owner' : member ? '/workspace' : roleHome[role]
  // Only the user portal shows storage, so only it asks for the figures.
  const dashboard = useUserDashboard()
  const summary = role === 'user' && !panel ? dashboard.data?.summary : null

  // Auto-close on route change for mobile width
  useEffect(() => {
    if (onClose) {
      onClose()
    }
  }, [location.pathname])

  const isCurrent = (to: string) =>
    to === '/dashboard' || to === '/admin' || to === '/moderator' || to === '/owner' || to === '/workspace' ? location.pathname === to : location.pathname.startsWith(to)
  const isHome = (to: string) => to === '/admin' || to === '/dashboard' || to === '/moderator' || to === '/owner' || to === '/workspace'
  const closeOnPhone = () => { if (window.innerWidth < 1024 && onClose) onClose() }
  const reduced = useReducedMotion()

  return (
    <aside
      className={cn(
        'fc-sidebar fixed z-50 flex flex-col',
        'top-0 bottom-0 left-0 w-[288px] overflow-y-auto',
        'lg:top-[84px] lg:bottom-[88px] lg:left-3 lg:w-[62px] lg:overflow-visible',
        'transform transition-transform duration-300 ease-out lg:translate-x-0',
        isOpen ? 'translate-x-0' : '-translate-x-full'
      )}
    >
      {/* ── Desk: an icon rail. The brand mark on top, the account at the foot. ── */}
      {/* --rail-n: how many icons this role has. The stylesheet sizes the icons from it, so a long rail (the administrator's) still fits under the top bar. */}
      <div className="fc-rail hidden lg:flex flex-col items-center px-2.5 py-2.5" style={{ '--rail-n': nav.length } as CSSProperties}>
        <FaceCloudLogo variant="icon" size="xs" tone="app" showText={false} showSubtitle={false} href={home} priority={true} />
        <div className="w-6 border-t border-line/60 my-2" />
        {nav.map(item => {
          const active = isCurrent(item.to)
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={isHome(item.to)}
              aria-label={item.label}
              data-tip={item.label}
              className={cn('fc-rail-item', active && 'fc-rail-item-active')}
            >
              {active && (
                <motion.span
                  layoutId="fc-rail-lens"
                  className="fc-lens"
                  style={{ inset: 0 }}
                  transition={reduced ? { duration: 0.15 } : { type: 'spring', bounce: 0.25, duration: 0.5 }}
                  aria-hidden="true"
                />
              )}
              <item.icon className="w-[19px] h-[19px]" aria-hidden="true" />
              {item.to === '/admin/inbox' && inboxUnread > 0 && <span className="absolute top-1 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-accent text-white text-[9px] font-bold flex items-center justify-center" aria-label={`${inboxUnread} unread`}>{inboxUnread > 9 ? '9+' : inboxUnread}</span>}
            </NavLink>
          )
        })}
        <div className="w-6 border-t border-line/60 my-2" />
        <UserMenu role={role} compact />
      </div>

      {/* ── Phone: the drawer, with names ─────────────────────────────────── */}
      <div className="lg:hidden flex flex-col flex-1">
        <div className="px-4 pt-4 pb-3">
          <div className="flex items-center justify-between gap-2">
            <FaceCloudLogo
              variant="horizontal"
              size="sm"
              tone="app"
              showSubtitle={false}
              href={home}
              priority={true}
            />
            {onClose && (
              <button
                onClick={onClose}
                className="fc-icon-btn !w-8 !h-8"
                type="button"
                aria-label="Close sidebar"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="mt-3 pt-3 border-t border-line/60">
            {role === 'moderator' && team ? (
              <div className="flex items-center gap-2.5" style={team.accent ? { borderLeft: `3px solid ${team.accent}`, paddingLeft: 10 } : undefined}>
                {team.logoUrl && <AuthedImage load={signal => getOrgLogoBlob(team.logoUrl as string, signal)} cacheKey={`team-logo-${team.id}-${team.logoUrl}`} alt="" box={28} rounded="rounded-lg" className="object-contain !border-0" />}
                <div className="min-w-0"><p className="text-[13px] font-semibold text-ink leading-tight truncate">{team.brandName}</p><p className="text-[11px] text-ink-mute leading-snug mt-0.5">{cfg.label}</p></div>
              </div>
            ) : (
              <>
                <p className="text-[13px] font-semibold text-ink leading-tight">{cfg.label}</p>
                <p className="text-[11px] text-ink-mute leading-snug mt-0.5">{cfg.tagline}</p>
              </>
            )}
          </div>
        </div>

        <nav className="flex-1 px-3 py-1">
          <p className="px-3 pt-1 pb-2 text-[11px] font-medium text-ink-faint tracking-wide">
            {cfg.navLabel}
          </p>
          <div className="flex flex-col gap-0.5">
            {nav.map(item => {
              const active = isCurrent(item.to)
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  // The portal's home link must not count as "current" on every page below it.
                  end={isHome(item.to)}
                  onClick={closeOnPhone}
                  className={cn('group fc-nav-item', active && 'fc-nav-item-active')}
                >
                  <item.icon
                    className={cn(
                      'w-[17px] h-[17px] flex-shrink-0 transition-colors',
                      active ? 'text-accent' : 'text-ink-faint group-hover:text-ink-mute'
                    )}
                  />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.to === '/admin/inbox' && inboxUnread > 0 && <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-accent text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0" aria-label={`${inboxUnread} unread`}>{inboxUnread > 99 ? '99+' : inboxUnread}</span>}
                  {active && <span className="w-1.5 h-1.5 rounded-full bg-accent flex-shrink-0" />}
                </NavLink>
              )
            })}
          </div>
        </nav>

        {/* Storage: what the backend can actually answer — how much has been stored. There is no plan
            or quota in the system, so no bar against a limit is drawn. */}
        {summary && (
          <div className="px-3 pb-2">
            <div className="fc-tile rounded-[18px] p-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-accent-tint flex items-center justify-center flex-shrink-0">
                  <HardDrive className="w-4 h-4 text-accent" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink leading-none">
                    {formatBytes(summary.storage_bytes)} stored
                  </p>
                  <p className="text-[11px] text-ink-mute mt-1 leading-none">
                    {summary.total_images} photo{summary.total_images === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="px-3 pb-3 mt-auto">
          <UserMenu role={role} />
        </div>
      </div>
    </aside>
  )
}
