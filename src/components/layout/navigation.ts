import {
  LayoutDashboard, Upload, Images, Users, Download, Settings, BarChart3, AlertCircle, ClipboardList, Server, UserCog, ShieldCheck, LockKeyhole, Eye, ScrollText, Bell, Briefcase, LineChart, UsersRound, ImageOff, Building2, ClipboardCheck, Mail, Inbox, FileDown, LogOut, UserRound, Star,
} from 'lucide-react'

/*
 * The menus of each portal and panel. Kept out of Sidebar.tsx so that file exports only its component (React Fast Refresh
 * can then update it in place while developing, instead of reloading the page).
 */
export const userNav = [
  { label: 'Overview',       icon: LayoutDashboard, to: '/dashboard' },
  { label: 'Upload Center',  icon: Upload,          to: '/dashboard/upload' },
  { label: 'My Images',      icon: Images,          to: '/dashboard/images' },
  { label: 'Person Folders', icon: Users,           to: '/dashboard/groups' },
  { label: 'Downloads',      icon: Download,        to: '/dashboard/downloads' },
  { label: 'Settings',       icon: Settings,        to: '/dashboard/settings' },
]

export const adminNav = [
  { label: 'Overview',           icon: LayoutDashboard, to: '/admin' },
  { label: 'Manage Users',       icon: Users,            to: '/admin/users' },
  { label: 'Organizations',      icon: Building2,        to: '/admin/organizations' },
  { label: 'Moderators',         icon: UserCog,          to: '/admin/moderators' },
  { label: 'Moderation',         icon: Eye,              to: '/admin/moderation' },
  { label: 'Invitations',        icon: Mail,             to: '/admin/invitations' },
  { label: 'Inbox',              icon: Inbox,            to: '/admin/inbox' },
  { label: 'Reviews',            icon: Star,             to: '/admin/reviews' },
  { label: 'Audit Logs',         icon: ClipboardList,    to: '/admin/audit-logs' },
  { label: 'Security Monitoring',icon: ShieldCheck,      to: '/admin/security' },
  { label: 'Privacy Audit',      icon: LockKeyhole,      to: '/admin/privacy' },
  { label: 'System Monitoring',  icon: Server,           to: '/admin/system' },
  { label: 'Statistics',         icon: LineChart,        to: '/admin/statistics' },
  { label: 'Upload Statistics',  icon: BarChart3,        to: '/admin/upload-statistics' },
  { label: 'Rejection Summary',  icon: AlertCircle,      to: '/admin/rejection-summary' },
  { label: 'Image Monitoring',   icon: Images,           to: '/admin/images' },
  { label: 'Settings',           icon: Settings,         to: '/admin/settings' },
]

export const moderatorNav = [
  { label: 'Moderator Dashboard', icon: LayoutDashboard, to: '/moderator' },
  { label: 'Member Management',    icon: Users,           to: '/moderator/members' },
  { label: 'Review & Dup. Queue',  icon: Eye,             to: '/moderator/queue' },
  { label: 'Identity Review',      icon: UsersRound,      to: '/moderator/identity' },
  { label: 'Rejected Images',      icon: ImageOff,        to: '/moderator/rejected' },
  { label: 'Batch Management',     icon: Briefcase,       to: '/moderator/batches' },
  { label: 'Download Requests',    icon: FileDown,        to: '/moderator/download-requests' },
  { label: 'Leave Requests',       icon: LogOut,          to: '/moderator/leave-requests' },
  { label: 'Notification Center',  icon: Bell,            to: '/moderator/notifications' },
  { label: 'Reports & Exports',    icon: BarChart3,       to: '/moderator/reports' },
  { label: 'Decision Log',         icon: ClipboardCheck,  to: '/moderator/logs' },
  { label: 'Audit Entries',        icon: ScrollText,      to: '/moderator/audit' },
  { label: 'Settings',             icon: Settings,        to: '/moderator/settings' },
]

/** The organization owner's panel: their organization first, then everything a moderator can do, then their own workspace. */
export const ownerNav = [
  { label: 'Overview',            icon: LayoutDashboard, to: '/owner' },
  { label: 'Users',               icon: Users,           to: '/owner/users' },
  { label: 'Moderator',           icon: ShieldCheck,     to: '/owner/moderator' },
  { label: 'Photo Review',        icon: Eye,             to: '/owner/queue' },
  { label: 'Uploads',             icon: Briefcase,       to: '/owner/batches' },
  { label: 'Rejected Photos',     icon: ImageOff,        to: '/owner/rejected' },
  { label: 'Download Requests',   icon: FileDown,        to: '/owner/download-requests' },
  { label: 'Leave Requests',      icon: LogOut,          to: '/owner/leave-requests' },
  { label: 'Reports',             icon: BarChart3,       to: '/owner/reports' },
  { label: 'Decision Log',        icon: ClipboardCheck,  to: '/owner/logs' },
  { label: 'Activity & Audit',    icon: ScrollText,      to: '/owner/audit' },
  { label: 'Notifications',       icon: Bell,            to: '/owner/notifications' },
  { label: 'Settings',            icon: Settings,        to: '/owner/settings' },
  { label: 'My Personal Workspace', icon: UserRound,     to: '/dashboard' },
]

/** An organization user's workspace: they work inside the organization, not as a simple user. */
export const memberNav = [
  { label: 'Overview',            icon: LayoutDashboard, to: '/workspace' },
  { label: 'Upload Photos',       icon: Upload,          to: '/workspace/upload' },
  { label: 'Organization Photos', icon: Images,          to: '/workspace/photos' },
  { label: 'Download Requests',   icon: FileDown,        to: '/workspace/download-requests' },
  { label: 'Notifications',       icon: Bell,            to: '/workspace/notifications' },
  { label: 'My Organization',     icon: Building2,       to: '/workspace/organization' },
  { label: 'Settings',            icon: Settings,        to: '/workspace/settings' },
]

export const navByRole = { user: userNav, admin: adminNav, moderator: moderatorNav }
