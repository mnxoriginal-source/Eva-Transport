import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthProvider";
import { useAuth, AppRole, roleHome } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageProvider";
import { ThemeProvider } from "@/contexts/ThemeProvider";
import RealtimeBridge from "@/components/RealtimeBridge";
import { ApiError } from "@/lib/api";
import { lazy, Suspense } from "react";

// Lazy load pages
const Index = lazy(() => import("./pages/Index"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RoleIntroduction = lazy(() => import("./pages/RoleIntroduction"));
const NotFound = lazy(() => import("./pages/NotFound"));
const WorkerDashboard = lazy(() => import("./pages/WorkerDashboard"));
const BusDriverDashboard = lazy(() => import("./pages/BusDriverDashboard"));
const TruckDriverDashboard = lazy(() => import("./pages/TruckDriverDashboard"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const FeaturePage = lazy(() => import("./pages/FeaturePage"));
const ChangePasswordPage = lazy(() => import("./pages/ChangePasswordPage"));
const ResetPasswordPage = lazy(() => import("./pages/AuthPages").then((m) => ({ default: m.ResetPasswordPage })));
const SetupPage = lazy(() => import("./pages/AuthPages").then((m) => ({ default: m.SetupPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      // Don't retry authorisation / validation failures.
      retry: (count, error) => !(error instanceof ApiError && error.status >= 400 && error.status < 500) && count < 2,
    },
  },
});

// Loading fallback
const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center bg-background">
    <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
  </div>
);

/**
 * Route guard. This only controls what the UI shows – the API independently authorises
 * every request from the signed JWT, so changing client-side values grants nothing.
 */
export const ProtectedRoute = ({ children, allowedRoles }: { children: React.ReactNode; allowedRoles?: AppRole[] }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) return <Navigate to={roleHome[user.role]} replace />;
  return <>{children}</>;
};

// Dashboard redirect based on role
const DashboardRedirect = () => {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.mustChangePassword ? "/change-password" : roleHome[user.role]} replace />;
};

export const AppRoutes = () => (
  <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route path="/" element={<Index />} />
      <Route path="/intro" element={<Navigate to="/" replace />} />
      <Route path="/intro/:role" element={<RoleIntroduction />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/change-password" element={<ChangePasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/setup" element={<SetupPage />} />
      <Route path="/dashboard" element={<DashboardRedirect />} />
      <Route path="/worker" element={<ProtectedRoute allowedRoles={["worker"]}><WorkerDashboard /></ProtectedRoute>} />
      <Route path="/bus-driver" element={<ProtectedRoute allowedRoles={["bus-driver"]}><BusDriverDashboard /></ProtectedRoute>} />
      <Route path="/truck-driver" element={<ProtectedRoute allowedRoles={["truck-driver"]}><TruckDriverDashboard /></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute allowedRoles={["admin"]}><AdminDashboard /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
      <Route path="/feature/:id" element={<FeaturePage />} />
      <Route path="/feature/:role/:featureId" element={<FeaturePage />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  </Suspense>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <RealtimeBridge />
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </TooltipProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
