import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
const AppShell = lazy(() => import('./components/layout/AppShell').then(m => ({ default: m.AppShell })))
import { ProtectedRoute } from './components/layout/ProtectedRoute'
const ModeratorAccessGate = lazy(() => import('./components/layout/ModeratorAccessGate').then(m => ({ default: m.ModeratorAccessGate })))

// Public & Auth pages
import Landing from './pages/Landing'
const About = lazy(() => import('./pages/About'))
const Contact = lazy(() => import('./pages/Contact'))
const ModeratorRole = lazy(() => import('./pages/ModeratorRole'))
const Login = lazy(() => import('./pages/Login'))
const Register = lazy(() => import('./pages/Register'))
const VerifyEmail = lazy(() => import('./pages/VerifyEmail'))
const ForgotPassword = lazy(() => import('./pages/ForgotPassword'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))
const VerifyEmailChange = lazy(() => import('./pages/VerifyEmailChange'))
const Unauthorized = lazy(() => import('./pages/Unauthorized'))
const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'))
const ModeratorLogin = lazy(() => import('./pages/moderator/ModeratorLogin'))

// User pages
const Dashboard = lazy(() => import('./pages/user/Dashboard'))
const UploadCenter = lazy(() => import('./pages/user/UploadCenter'))
const UploadSingle = lazy(() => import('./pages/user/UploadSingle'))
const UploadMultiple = lazy(() => import('./pages/user/UploadMultiple'))
const UploadZip = lazy(() => import('./pages/user/UploadZip'))
const ProcessingPage = lazy(() => import('./pages/user/ProcessingPage'))
const Albums = lazy(() => import('./pages/user/Albums'))
const AlbumDetail = lazy(() => import('./pages/user/AlbumDetail'))
const Trash = lazy(() => import('./pages/user/Trash'))
const Duplicates = lazy(() => import('./pages/user/Duplicates'))
const Moments = lazy(() => import('./pages/user/Moments'))
const EventDetail = lazy(() => import('./pages/user/Moments').then(m => ({ default: m.EventDetail })))
const MemoryDetail = lazy(() => import('./pages/user/Moments').then(m => ({ default: m.MemoryDetail })))
const Search = lazy(() => import('./pages/user/Search'))
const FolderHistory = lazy(() => import('./pages/user/FolderHistory'))
const ComparePage = lazy(() => import('./pages/user/ComparePage'))
const MyImages = lazy(() => import('./pages/user/MyImages'))
const ImageDetail = lazy(() => import('./pages/user/ImageDetail'))
const PhotoEditor = lazy(() => import('./pages/user/PhotoEditor'))
const PersonReview = lazy(() => import('./pages/user/PersonReview'))
const IdentityGroups = lazy(() => import('./pages/user/IdentityGroups'))
const GroupDetail = lazy(() => import('./pages/user/GroupDetail'))
const Downloads = lazy(() => import('./pages/user/Downloads'))
const Notifications = lazy(() => import('./pages/user/Notifications'))
const ActivityLogs = lazy(() => import('./pages/user/ActivityLogs'))
const Settings = lazy(() => import('./pages/user/Settings'))
const LiveEnhancement = lazy(() => import('./pages/user/LiveEnhancement'))
const ProcessingJobs = lazy(() => import('./pages/user/ProcessingJobs'))

// Admin pages
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'))
const OrganizationHome = lazy(() => import('./pages/user/OrganizationHome'))
const OwnerOverview = lazy(() => import('./pages/owner/OwnerOverview'))
const OwnerUsers = lazy(() => import('./pages/owner/OwnerUsers'))
const OwnerModerator = lazy(() => import('./pages/owner/OwnerModerator'))
const OwnerSettings = lazy(() => import('./pages/owner/OwnerSettings'))
const OwnerAccessGate = lazy(() => import('./lib/ownerPanel').then(m => ({ default: m.OwnerAccessGate })))
const MemberAccessGate = lazy(() => import('./lib/memberWorkspace').then(m => ({ default: m.MemberAccessGate })))
const MemberDashboardRedirect = lazy(() => import('./lib/memberWorkspace').then(m => ({ default: m.MemberDashboardRedirect })))
const MemberOverview = lazy(() => import('./pages/workspace/MemberOverview'))
const MemberPhotos = lazy(() => import('./pages/workspace/MemberPhotos'))
const MemberUpload = lazy(() => import('./pages/workspace/MemberUpload'))
const MemberOrganization = lazy(() => import('./pages/user/MemberOrganization'))
const LeaveRequests = lazy(() => import('./pages/moderator/LeaveRequests'))
const OrganizationDetail = lazy(() => import('./pages/admin/OrganizationDetail'))
const Organizations = lazy(() => import('./pages/admin/Organizations'))
const InvitationAccept = lazy(() => import('./pages/InvitationAccept'))
const AcceptInvitation = lazy(() => import('./pages/AcceptInvitation'))
const IdentityReview = lazy(() => import('./pages/moderator/IdentityReview'))
const ModerationLogs = lazy(() => import('./pages/moderator/ModerationLogs'))
const RejectedImages = lazy(() => import('./pages/moderator/RejectedImages'))
const Statistics = lazy(() => import('./pages/admin/Statistics'))
const UsersPage = lazy(() => import('./pages/admin/Users'))
const AuditLogs = lazy(() => import('./pages/admin/AuditLogs'))
const Security = lazy(() => import('./pages/admin/Security'))
const Moderators = lazy(() => import('./pages/admin/Moderators'))
const ModerationOverview = lazy(() => import('./pages/admin/ModerationOverview'))
const Invitations = lazy(() => import('./pages/admin/Invitations'))
const SystemMonitoring = lazy(() => import('./pages/admin/SystemMonitoring'))
const UploadStatistics = lazy(() => import('./pages/admin/UploadStatistics'))
const RejectionSummary = lazy(() => import('./pages/admin/RejectionSummary'))
const ImageMonitoring = lazy(() => import('./pages/admin/ImageMonitoring'))
const PrivacyAudit = lazy(() => import('./pages/admin/PrivacyAudit'))
const ContactInbox = lazy(() => import('./pages/admin/ContactInbox'))
const AdminReviews = lazy(() => import('./pages/admin/Reviews'))

// Moderator pages
const ModeratorDashboard = lazy(() => import('./pages/moderator/ModeratorDashboard'))
const ReviewQueue = lazy(() => import('./pages/moderator/ReviewQueue'))
const ModeratorImageReview = lazy(() => import('./pages/moderator/ModeratorImageReview'))
const ModeratorAudit = lazy(() => import('./pages/moderator/ModeratorAudit'))
const ModeratorSettings = lazy(() => import('./pages/moderator/ModeratorSettings'))
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'))
const MemberManagement = lazy(() => import('./pages/moderator/MemberManagement'))
const BatchManagement = lazy(() => import('./pages/moderator/BatchManagement'))
const NotificationCenter = lazy(() => import('./pages/moderator/NotificationCenter'))
const DownloadRequestQueue = lazy(() => import('./pages/moderator/DownloadRequestQueue'))
const DownloadRequestReview = lazy(() => import('./pages/moderator/DownloadRequestReview'))
const DownloadRequests = lazy(() => import('./pages/user/DownloadRequests'))
const DownloadRequestDetail = lazy(() => import('./pages/user/DownloadRequestDetail'))
const ReportsExports = lazy(() => import('./pages/moderator/ReportsExports'))
const NotFound = lazy(() => import('./pages/NotFound'))

import { ScrollToTop } from './components/layout/ScrollToTop'
import { RouteSeo } from './components/seo/RouteSeo'

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <RouteSeo />
      {/* Every page except the landing page is its own file, loaded when it is first opened: the first visit downloads far less JavaScript. */}
      <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
      <Routes>
        {/* Public Marketing & Auth */}
        <Route path="/" element={<Landing />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        {/* An information page about the role. Deliberately not under /moderator,
            which is the protected portal. */}
        <Route path="/roles/moderator" element={<ModeratorRole />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/signup" element={<Navigate to="/register" replace />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password/:uid/:token" element={<ResetPassword />} />
        {/* The link emailed to a new address after the email was changed; opening it confirms the address. */}
        <Route path="/verify-email-change/:uid/:token" element={<VerifyEmailChange />} />
        <Route path="/unauthorized" element={<Unauthorized />} />
        
        {/* Protected Admin & Moderator Login Paths */}
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/moderator/login" element={<ModeratorLogin />} />
        <Route path="/invitations/:token" element={<InvitationAccept />} />
        {/* The administrator's account invitation (create the account, choose a password), emailed as /accept-invitation?token=…
            Not the team invitation above. Public, and it never signs anyone in: each account type signs in on its own page. */}
        <Route path="/accept-invitation" element={<AcceptInvitation />} />

        {/* User Dashboard Protected Pipeline */}
        <Route 
          path="/dashboard" 
          element={
            <ProtectedRoute allowedRole="user">
              {/* A user of an organization works in the Organization Workspace, never as a simple user. */}
              <MemberDashboardRedirect>
                <AppShell role="user" />
              </MemberDashboardRedirect>
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="upload" element={<UploadCenter />} />
          <Route path="upload/single" element={<UploadSingle />} />
          <Route path="upload/multiple" element={<UploadMultiple />} />
          <Route path="upload/zip" element={<UploadZip />} />
          <Route path="processing/:id" element={<ProcessingPage />} />
          <Route path="images" element={<MyImages />} />
          <Route path="images/:id" element={<ImageDetail />} />
          <Route path="images/:id/edit" element={<PhotoEditor />} />
          <Route path="images/:id/compare" element={<ComparePage />} />
          <Route path="albums" element={<Albums />} />
          <Route path="albums/:id" element={<AlbumDetail />} />
          <Route path="trash" element={<Trash />} />
          <Route path="duplicates" element={<Duplicates />} />
          <Route path="places" element={<Navigate to="/dashboard/images" replace />} />
          <Route path="moments" element={<Moments />} />
          <Route path="moments/memories/:id" element={<MemoryDetail />} />
          <Route path="moments/events/:id" element={<EventDetail />} />
          <Route path="search" element={<Search />} />
          <Route path="groups" element={<IdentityGroups />} />
          <Route path="groups/review" element={<PersonReview />} />
          <Route path="groups/history" element={<FolderHistory />} />
          <Route path="groups/:id" element={<GroupDetail />} />
          <Route path="downloads" element={<Downloads />} />
          <Route path="download-requests" element={<DownloadRequests />} />
          <Route path="download-requests/:id" element={<DownloadRequestDetail />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="activity" element={<ActivityLogs />} />
          <Route path="organization" element={<OrganizationHome />} />
          <Route path="settings" element={<Settings />} />
          {/* The separate uploader page was folded into the Upload screens (preset and lighting are chosen there); keep old bookmarks working. */}
          <Route path="enhance" element={<Navigate to="/dashboard/upload" replace />} />
          <Route path="live-enhancement" element={<LiveEnhancement />} />
          <Route path="jobs" element={<ProcessingJobs />} />
        </Route>

        {/* Admin Dashboard Protected Pipeline */}
        <Route 
          path="/admin" 
          element={
            <ProtectedRoute allowedRole="admin">
              <AppShell role="admin" />
            </ProtectedRoute>
          }
        >
          <Route index element={<AdminOverview />} />
          <Route path="statistics" element={<Statistics />} />
          <Route path="settings" element={<AdminSettings />} />
          <Route path="users" element={<UsersPage />} />
          <Route path="audit-logs" element={<AuditLogs />} />
          <Route path="inbox" element={<ContactInbox />} />
          <Route path="reviews" element={<AdminReviews />} />
          <Route path="security" element={<Security />} />
          <Route path="privacy" element={<PrivacyAudit />} />
          <Route path="organizations" element={<Organizations />} />
          <Route path="organizations/:id" element={<OrganizationDetail />} />
          <Route path="moderators" element={<Moderators />} />
          <Route path="moderation" element={<ModerationOverview />} />
          <Route path="invitations" element={<Invitations />} />
          <Route path="api-docs" element={<Navigate to="/admin" replace />} />
          <Route path="api-test" element={<Navigate to="/admin" replace />} />
          <Route path="system" element={<SystemMonitoring />} />
          <Route path="upload-statistics" element={<UploadStatistics />} />
          <Route path="rejection-summary" element={<RejectionSummary />} />
          <Route path="images" element={<ImageMonitoring />} />
          <Route path="logs" element={<Navigate to="/admin/audit-logs" replace />} />
        </Route>

        {/* Moderator Dashboard Protected Pipeline */}
        <Route 
          path="/moderator" 
          element={
            <ModeratorAccessGate>
              <AppShell role="moderator" />
            </ModeratorAccessGate>
          }
        >
          <Route index element={<ModeratorDashboard />} />
          <Route path="members" element={<MemberManagement />} />
          <Route path="queue" element={<ReviewQueue />} />
          <Route path="images/:id" element={<ModeratorImageReview />} />
          <Route path="logs" element={<ModerationLogs />} />
          <Route path="identity" element={<IdentityReview />} />
          <Route path="rejected" element={<RejectedImages />} />
          <Route path="batches" element={<BatchManagement />} />
          <Route path="notifications" element={<NotificationCenter />} />
          <Route path="download-requests" element={<DownloadRequestQueue />} />
          <Route path="leave-requests" element={<LeaveRequests />} />
          {/* Links from notifications carry ?organization=<id>; the page switches the panel to it. */}
          <Route path="download-requests/:id" element={<DownloadRequestReview />} />
          <Route path="reports" element={<ReportsExports />} />
          <Route path="audit" element={<ModeratorAudit />} />
          <Route path="settings" element={<ModeratorSettings />} />
        </Route>

        {/* Organization Owner Panel: the owner signs in on the ordinary sign-in page; only an owner gets in. The review, upload,
            download, leave, report and audit pages are the moderator's own pages, here working on the owner's organization. */}
        <Route
          path="/owner"
          element={
            <ProtectedRoute allowedRole="user">
              <OwnerAccessGate>
                <AppShell role="user" panel="owner" />
              </OwnerAccessGate>
            </ProtectedRoute>
          }
        >
          <Route index element={<OwnerOverview />} />
          <Route path="users" element={<OwnerUsers />} />
          <Route path="members" element={<Navigate to="/owner/users" replace />} />
          <Route path="moderator" element={<OwnerModerator />} />
          <Route path="queue" element={<ReviewQueue />} />
          <Route path="images/:id" element={<ModeratorImageReview />} />
          <Route path="batches" element={<BatchManagement />} />
          <Route path="rejected" element={<RejectedImages />} />
          <Route path="download-requests" element={<DownloadRequestQueue />} />
          <Route path="download-requests/:id" element={<DownloadRequestReview />} />
          <Route path="leave-requests" element={<LeaveRequests />} />
          <Route path="reports" element={<ReportsExports />} />
          <Route path="logs" element={<ModerationLogs />} />
          <Route path="audit" element={<ModeratorAudit />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="settings" element={<OwnerSettings />} />
        </Route>

        {/* Organization Workspace: a user of an organization (invited by its owner or moderator). Uploads go into the
            organization for its moderator to review; downloads are requests the moderator decides, never direct. */}
        <Route
          path="/workspace"
          element={
            <ProtectedRoute allowedRole="user">
              <MemberAccessGate>
                <AppShell role="user" panel="member" />
              </MemberAccessGate>
            </ProtectedRoute>
          }
        >
          <Route index element={<MemberOverview />} />
          <Route path="upload" element={<MemberUpload />} />
          <Route path="photos" element={<MemberPhotos />} />
          <Route path="download-requests" element={<DownloadRequests />} />
          <Route path="download-requests/:id" element={<DownloadRequestDetail />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="organization" element={<MemberOrganization />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        {/* Fallback 404 handler */}
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
