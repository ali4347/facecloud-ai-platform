# Organization Management Panel: what exists, what was added, what is missing

One person sees one panel per role; every section below points at a page or card that already existed, or at the small piece added on
`release/frontend-rc` to join them. "Missing" means the backend offers no endpoint for that role (or the role by design does not do it).

| Section | Owner (`/dashboard/organization`) | Moderator (`/moderator/...`) | Platform Admin (`/admin/...`) |
|---|---|---|---|
| Overview | existing stat cards; **added** section bar | existing dashboard `/moderator` | **added** `/admin/organizations/:id` (Manage, read-only) |
| Organizational users | existing People table (role, deactivate, remove) | existing `/moderator/members` | counts only on Manage (the members list belongs to the organization's staff) |
| Moderators | existing People table (make moderator) and invite | none by design (the owner manages moderators) | existing Moderators list (**enhanced**: sign-in state, resend) and the Manage moderators table |
| Image gallery / upload history | **missing**: no owner endpoint; review work is the moderator's | existing `/moderator/batches`, `/moderator/rejected` | platform-wide Image Monitoring only (not per organization) |
| Image quality review | **missing** by design (moderator task) | existing `/moderator/queue`, `/moderator/images/:id` | platform-wide `/admin/moderation` |
| Download requests | **added** read-only card | existing queue and review | none needed |
| Subscription & seat capacity | existing Plan card; **added** bar (used / max users) | **added** bar (same figures, read-only) | existing list and Edit; Manage shows capacity |
| Member leave requests | **added** read-only card | **added** `/moderator/leave-requests` | **missing**: the emergency-override endpoint has no list to drive a screen |
| Notifications | existing `/dashboard/notifications` (linked from the bar) | existing `/moderator/notifications` | none |
| Activity / audit | existing Recent activity card | existing `/moderator/audit`, `/moderator/logs` | platform `/admin/audit-logs`; **missing** per-organization view (the organization audit trail is staff-only in the API) |
| Organization selector | existing (owner of several organizations) | existing "Working in" (moderator of several) | the Organizations list itself |

## Navigation
`OrganizationSectionBar` is the one strip: organization name, role, plan, `used / max users` (read-only, from the organization API) and the
sections the role can open. Owner sections are anchors on the owner's single page; moderator sections are the portal's routes. A section a role
cannot open is not listed, so there are no dead links.

## Admin: Manage organization
`GET /api/organizations/admin/{id}/` plus the administrator's account list (moderators with `moderator_memberships` for that organization). Read-only:
owner or invited owner (with the existing Resend/Cancel panel), capacity, head counts, settings, moderators with their sign-in state. No member names,
no personal workspace, no photos. Name, plan and status stay on the Organizations list.
