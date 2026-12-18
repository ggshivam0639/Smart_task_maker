import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Toaster } from 'sonner';
import AppShell from './components/layout/AppShell.jsx';
import { ProtectedRoute, PublicOnlyRoute } from './components/auth/RouteGuards.jsx';

// Route-level code splitting keeps TipTap (documents) and Recharts (charts) out of the
// initial download; the entry bundle only carries the shell and login/register.
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const AllTasks = lazy(() => import('./pages/AllTasks.jsx'));
const MyDay = lazy(() => import('./pages/MyDay.jsx'));
const Notes = lazy(() => import('./pages/Notes.jsx'));
const Documents = lazy(() => import('./pages/Documents.jsx'));
const Assistant = lazy(() => import('./pages/Assistant.jsx'));
const Upcoming = lazy(() => import('./pages/Upcoming.jsx'));
const Completed = lazy(() => import('./pages/Completed.jsx'));
const Archived = lazy(() => import('./pages/Archived.jsx'));
const Board = lazy(() => import('./pages/Board.jsx'));
const Calendar = lazy(() => import('./pages/Calendar.jsx'));
const Productivity = lazy(() => import('./pages/Productivity.jsx'));
const NotFound = lazy(() => import('./pages/NotFound.jsx'));

const fallback = (
  <p role="status" className="p-8 text-center text-sm text-muted-foreground">
    Loading…
  </p>
);

function page(Component) {
  return (
    <Suspense fallback={fallback}>
      <Component />
    </Suspense>
  );
}

export default function App() {
  return (
    <>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="login" element={page(Login)} />
          <Route path="register" element={page(Register)} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route index element={page(Dashboard)} />
            <Route path="my-day" element={page(MyDay)} />
            <Route path="tasks" element={page(AllTasks)} />
            <Route path="notes" element={page(Notes)} />
            <Route path="documents" element={page(Documents)} />
            <Route path="assistant" element={page(Assistant)} />
            <Route path="board" element={page(Board)} />
            <Route path="upcoming" element={page(Upcoming)} />
            <Route path="completed" element={page(Completed)} />
            <Route path="archived" element={page(Archived)} />
            <Route path="calendar" element={page(Calendar)} />
            <Route path="productivity" element={page(Productivity)} />
            <Route path="settings" element={page(Settings)} />
            <Route path="*" element={page(NotFound)} />
          </Route>
        </Route>
      </Routes>

      <Toaster position="bottom-right" closeButton toastOptions={{ duration: 3000 }} />
    </>
  );
}
