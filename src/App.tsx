import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { DashboardLayout } from "@/components/DashboardLayout";
import { PageLoading } from "@/components/PageLoading";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { lazy, Suspense } from "react";

// Eager load critical routes
import Index from "./pages/Index";
import Auth from "./pages/Auth";

// Lazy load secondary routes
const StudentRecord = lazy(() => import("./pages/StudentRecord"));
const Students = lazy(() => import("./pages/Students"));
const Instructors = lazy(() => import("./pages/Instructors"));
const Vehicles = lazy(() => import("./pages/Vehicles"));
const Schedule = lazy(() => import("./pages/Schedule"));
const Exams = lazy(() => import("./pages/Exams"));
const Payments = lazy(() => import("./pages/Payments"));
const PaymentReceipt = lazy(() => import("./pages/PaymentReceipt"));
const Settings = lazy(() => import("./pages/Settings"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Landing = lazy(() => import("./pages/Landing"));
const Leads = lazy(() => import("./pages/Leads"));
const Expenses = lazy(() => import("./pages/Expenses"));
const PasswordRecovery = lazy(() => import("./pages/PasswordRecovery"));
const AuthCallback = lazy(() => import("./pages/AuthCallback"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Lazy load chatbot
const AIChatbot = lazy(() => import("./components/AIChatbot").then(m => ({ default: m.AIChatbot })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
    },
  },
});

function AIChatbotWrapper() {
  const { isStaff, isAdmin, loading, user, staffMfaStatus } = useAuth();
  const location = useLocation();
  const publicRoutes = ['/welcome', '/auth', '/auth/callback', '/forgot-password', '/reset-password'];
  if (loading || !isStaff || staffMfaStatus !== 'ready' || publicRoutes.includes(location.pathname) || import.meta.env.VITE_AI_ASSISTANT_ENABLED !== "true") return null;
  return (
    <Suspense fallback={null}>
      <AIChatbot key={user?.id} isAdmin={isAdmin} />
    </Suspense>
  );
}

function AppRoutes() {
  return (
    <>
      <Suspense fallback={<PageLoading />}>
        <Routes>
          <Route path="/welcome" element={<Landing />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/forgot-password" element={<PasswordRecovery />} />
          <Route path="/reset-password" element={<PasswordRecovery />} />
          <Route path="/payments/:paymentId/receipt" element={<ProtectedRoute><PaymentReceipt /></ProtectedRoute>} />
          <Route element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
            <Route path="/" element={<Index />} />
            <Route path="/students" element={<Students />} />
            <Route path="/students/:id" element={<StudentRecord />} />
            <Route path="/instructors" element={<Instructors />} />
            <Route path="/vehicles" element={<Vehicles />} />
            <Route path="/schedule" element={<Schedule />} />
            <Route path="/exams" element={<Exams />} />
            <Route path="/payments" element={<Payments />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/leads" element={<Leads />} />
            <Route path="/expenses" element={<ProtectedRoute requireAdmin><Expenses /></ProtectedRoute>} />
            <Route path="/settings" element={<Settings />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <AIChatbotWrapper />
    </>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <LanguageProvider>
      <AuthProvider>
        <ThemeProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </TooltipProvider>
        </ThemeProvider>
      </AuthProvider>
    </LanguageProvider>
  </QueryClientProvider>
);

export default App;
