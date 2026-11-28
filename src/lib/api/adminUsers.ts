import { apiFetch } from './client'

/** One account as the administrator sees it (the backend's AdminUserSerializer). */
export interface AdminUser {
  id: number
  username: string
  email: string
  role: 'user' | 'moderator' | 'admin'
  is_email_verified: boolean
  is_suspended: boolean
  suspension_reason: string
  is_active: boolean
  date_joined: string
  /** Null if the account has never signed in. */
  last_login?: string | null
  /** How many photos the account uploaded. Missing on a backend older than PR #86. */
  uploads_count?: number
  full_name?: string
  /**
   * `personal`: only their own private workspace. `organization`: an active member of at least one shared organization
   * (they still have a private workspace too). Missing on a backend older than PR #176.
   */
  account_type?: 'personal' | 'organization'
  /** In how many shared organizations the account is an active member. */
  shared_organization_count?: number
  /** The person has no password of their own yet (an administrator created the account without one). Missing on an older backend. */
  password_setup_pending?: boolean
  /** True when nothing stops this account from signing in right now. Missing on an older backend. */
  login_ready?: boolean
  /** Why it cannot sign in: codes among inactive, suspended, email_unverified, password_setup_pending, no_active_moderator_membership. */
  login_blockers?: string[]
  /** Every shared organization the account moderates or belongs to, any status. */
  moderator_memberships?: ModeratorMembership[]
  /** What happened to the last setup / reset e-mail. Never carries a link or a token. */
  setup_email?: SetupEmail
  /** Moderator portal: null = moderates nothing; false = may sign in but the moderator portal would refuse (memberships or organization suspended); true = ready. Missing on an older backend. */
  moderator_portal_ready?: boolean | null
}

export interface ModeratorMembership { organization_id: number; organization_name: string; status: string; organization_status: string }
export interface SetupEmail { status: 'sent' | 'failed' | 'none'; at: string | null; kind: 'account_created' | 'password_reset' | null }

export type AccountType = 'personal' | 'organization'

/**
 * How an account reads in the admin screens. The two types are not exclusive identities: every account has its private
 * workspace, and an "organization" account is also an active member of shared organizations. So it reads
 * "Personal + 2 Organizations", never just "Organization".
 */
export function accountTypeLabel(type: AccountType | null | undefined, sharedCount?: number | null): string {
  if (type === 'personal') return 'Personal'
  if (type !== 'organization') return '—'
  if (typeof sharedCount !== 'number' || sharedCount < 1) return 'Personal + Organization(s)'
  return `Personal + ${sharedCount} Organization${sharedCount === 1 ? '' : 's'}`
}

/** Every account, newest first. Administrator only. */
export function listAdminUsers(signal?: AbortSignal): Promise<AdminUser[]> {
  return apiFetch<AdminUser[]>('/api/user/admin/users/', { signal })
}

export interface AdminUserPage { count: number; next: string | null; previous: string | null; results: AdminUser[] }

/**
 * One page of accounts, searched and filtered by the server (`?q=` matches username, email and name).
 * Without `page` the backend answers a plain array, so the page number is always sent here.
 */
export function listAdminUsersPage(
  params: { q?: string; role?: 'user' | 'moderator' | 'admin'; status?: 'active' | 'suspended' | 'inactive'; accountType?: AccountType; page: number; pageSize: number },
  signal?: AbortSignal,
): Promise<AdminUserPage> {
  const query = new URLSearchParams({ page: String(params.page), page_size: String(params.pageSize) })
  if (params.q) query.set('q', params.q)
  if (params.role) query.set('role', params.role)
  if (params.status) query.set('status', params.status)
  if (params.accountType) query.set('account_type', params.accountType)
  return apiFetch<AdminUserPage>(`/api/user/admin/users/?${query}`, { signal })
}

/** Suspend or reactivate an account. A reason, when given, is stored with the suspension; reactivating clears it on the backend. */
export function setAdminUserSuspended(id: number, suspended: boolean, reason = ''): Promise<AdminUser> {
  return apiFetch<AdminUser>(`/api/user/admin/users/${id}/`, {
    method: 'PATCH',
    body: suspended && reason ? { is_suspended: true, suspension_reason: reason } : { is_suspended: suspended },
  })
}

export interface NewAccountRequest {
  username: string
  email: string
  /** Leave out to e-mail the person a link to choose their own password (the administrator never knows it). */
  password?: string
  role: 'user' | 'moderator'
  /** The organization a moderator works for. Required for a moderator once there is more than one organization. */
  organization_id?: number
  /**
   * Required with role `moderator` (backend PR #176): why the administrator adds this moderator instead of the organization's owner
   * inviting them; at least 8 characters, kept in the organization's audit trail. Not sent for any other role. Missing or short: 400 on `reason`.
   */
  reason?: string
}

/**
 * Create an already-verified account for someone. Without `password` the person is e-mailed a link to choose their own
 * (recommended: the administrator never knows it); with one, the administrator hands it over themselves.
 *
 * The backend never e-mails or returns a password. A moderator is placed in the one
 * shared organization, or refused with a plain message when there is none or several. Errors come
 * back as field messages (email, username, password, role) or a `detail`; ApiError carries them.
 */
export function createAdminUser(request: NewAccountRequest): Promise<AdminUser> {
  return apiFetch<AdminUser>('/api/user/admin/users/', { method: 'POST', body: request })
}

/** One account in detail: every organization it belongs to (its private workspace marked `is_personal`) and what it stores. */
export interface AdminUserDetail extends AdminUser {
  display_name?: string
  organization_name?: string
  job_title?: string
  country?: string
  active_sessions?: number
  organizations?: { id: number; name: string; is_personal: boolean; role: 'owner' | 'moderator' | 'member'; status: string }[]
  /** `storage_bytes` = the size of the person's original uploads, trash included. */
  usage?: { upload_batches?: number; storage_bytes?: number; [key: string]: number | undefined }
}

export function getAdminUserDetail(id: number, signal?: AbortSignal): Promise<AdminUserDetail> {
  return apiFetch<AdminUserDetail>(`/api/user/admin/users/${id}/`, { signal })
}

/**
 * E-mail the person a link to choose a new password. Nothing secret comes back: no password, no token.
 * Refused for a suspended or inactive account, and for an administrator account unless the caller is a superuser.
 */
export function sendAdminPasswordReset(id: number): Promise<{ detail?: string; email?: string; email_status?: 'sent' }> {
  return apiFetch<{ detail?: string; email?: string; email_status?: 'sent' }>(`/api/user/admin/users/${id}/password-reset/`, { method: 'POST' })
}
