import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { ShieldAlert } from 'lucide-react';
import { AppProvider, useApp } from './contexts/AppContext';
import { hasRouteAccess } from './utilities/permissions';
import LoginPage from './pages/LoginPage';
import EmptyState from './components/common/EmptyState';

const AppLayout = lazy(() => import('./layouts/AppLayout'));
const OverviewPage = lazy(() => import('./pages/OverviewPage'));
const MyRequestsPage = lazy(() => import('./pages/MyRequestsPage'));
const CreateRequestPage = lazy(() => import('./pages/CreateRequestPage'));
const WorkflowsPage = lazy(() => import('./pages/WorkflowsPage'));
const ApprovalsPage = lazy(() => import('./pages/ApprovalsPage'));
const DepartmentTasksPage = lazy(() => import('./pages/DepartmentTasksPage'));
const RequestDetailPage = lazy(() => import('./pages/RequestDetailPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const AuditLogsPage = lazy(() => import('./pages/AuditLogsPage'));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'));
const PoliciesPage = lazy(() => import('./pages/PoliciesPage'));
const EmployeesPage = lazy(() => import('./pages/EmployeesPage'));
const DepartmentsPage = lazy(() => import('./pages/DepartmentsPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));

function RouteLoader() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-xs font-semibold text-[#174D3B]">
      Loading workspace module...
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { currentUser } = useApp();
  const location = useLocation();

  if (!currentUser) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (!hasRouteAccess(currentUser.role, location.pathname)) {
    return (
      <div className="p-6">
        <EmptyState
          icon={ShieldAlert}
          title="Access Restricted for Your Role"
          description={`Your current role (${currentUser.role}) does not have permission to view "${location.pathname}".`}
          action={
            <a
              href="/overview"
              className="inline-block px-4 py-2 rounded-xl bg-[#174D3B] text-white text-xs font-semibold"
            >
              Go to Your Dashboard
            </a>
          }
        />
      </div>
    );
  }

  return children;
}

function AppRoutes() {
  const { currentUser } = useApp();

  return (
    <Suspense fallback={<RouteLoader />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            currentUser ? (
              <AppLayout />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        >
          <Route index element={<Navigate to="/overview" replace />} />
          <Route path="overview" element={<ProtectedRoute><OverviewPage /></ProtectedRoute>} />
          <Route path="my-requests" element={<ProtectedRoute><MyRequestsPage /></ProtectedRoute>} />
          <Route path="create-request" element={<ProtectedRoute><CreateRequestPage /></ProtectedRoute>} />
          <Route path="workflows" element={<ProtectedRoute><WorkflowsPage /></ProtectedRoute>} />
          <Route path="approvals" element={<ProtectedRoute><ApprovalsPage /></ProtectedRoute>} />
          <Route path="department-tasks" element={<ProtectedRoute><DepartmentTasksPage /></ProtectedRoute>} />
          <Route path="requests/:id" element={<ProtectedRoute><RequestDetailPage /></ProtectedRoute>} />
          <Route path="notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
          <Route path="audit-logs" element={<ProtectedRoute><AuditLogsPage /></ProtectedRoute>} />
          <Route path="analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
          <Route path="policies" element={<ProtectedRoute><PoliciesPage /></ProtectedRoute>} />
          <Route path="employees" element={<ProtectedRoute><EmployeesPage /></ProtectedRoute>} />
          <Route path="departments" element={<ProtectedRoute><DepartmentsPage /></ProtectedRoute>} />
          <Route path="settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Route>
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppRoutes />
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3500,
            style: {
              background: '#174D3B',
              color: '#F7F6F0',
              borderRadius: '14px',
              fontSize: '13px',
              fontWeight: '500',
              border: '1px solid #22966B',
            },
            error: {
              style: {
                background: '#8E2A23',
                color: '#F7F6F0',
                border: '1px solid #E58B83',
              },
            },
          }}
        />
      </BrowserRouter>
    </AppProvider>
  );
}
