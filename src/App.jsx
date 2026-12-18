import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import ScrollToTop from './components/ScrollToTop';
import Home from '@/pages/Home';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import ProtectedRoute from '@/components/ProtectedRoute';
import LoginRedirect from '@/components/game/LoginRedirect';
import Player from '@/pages/Player';
import Guest from '@/pages/Guest';
import { lazy, Suspense } from 'react';
// Add page imports here

// Noncritical pages load on demand: the arena bundle stays small, and the same
// Suspense fallback covers multiplayer, the Field Guide and break-room settings.
const Multiplayer = lazy(() => import('@/pages/Multiplayer'));
const FieldGuide = lazy(() => import('@/pages/FieldGuide'));
const Settings = lazy(() => import('@/pages/Settings'));
const lazyPage = page => <Suspense fallback={<div role="status" className="fixed inset-0 flex items-center justify-center text-sm text-muted-foreground">Loading…</div>}>{page}</Suspense>;

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Public landing/guide/settings/auth never redirect. ProtectedRoute owns login.
  const publicPaths = ['/', '/guest', '/field-guide', '/settings', '/login', '/register', '/forgot-password', '/reset-password'];
  if (authError?.type === 'user_not_registered' && !publicPaths.includes(window.location.pathname)) return <UserNotRegisteredError />;

  // Render the main app
  return (
    <Routes>
      {/* Add your page Route elements here */}
      <Route path="/" element={<Home />} />
      <Route path="/guest" element={<Guest />} />
      <Route path="/field-guide" element={lazyPage(<FieldGuide />)} />
      <Route path="/settings" element={lazyPage(<Settings />)} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<ProtectedRoute unauthenticatedElement={<LoginRedirect />} />}>
        <Route path="/player" element={<Player />} />
        <Route path="/multiplayer" element={<Suspense fallback={<div role="status" className="fixed inset-0 flex items-center justify-center text-sm text-muted-foreground">Loading…</div>}><Multiplayer /></Suspense>} />
      </Route>
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App