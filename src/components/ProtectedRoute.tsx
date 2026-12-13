import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { PageLoading } from '@/components/PageLoading';
import { StaffMfaChallenge } from '@/components/StaffMfaChallenge';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requireAdmin?: boolean;
  requireStaff?: boolean;
}

export function ProtectedRoute({ children, requireAdmin = false, requireStaff = true }: ProtectedRouteProps) {
  const { user, loading, isAdmin, isStaff, accessError, staffMfaStatus } = useAuth();
  const { t, text } = useLanguage();
  const location = useLocation();

  if (loading) {
    return <PageLoading />;
  }

  if (!user) {
    return <Navigate to="/auth" replace state={{ returnTo: location.pathname + location.search }} />;
  }

  if (accessError) {
    return (
      <main className="grid min-h-screen place-content-center gap-4 p-6 text-center">
        <p role="alert">{text('Impossible de vérifier vos droits d’accès.', 'ما نجّمناش نتثبّتوا من الصلاحيّات متاع حسابك.')}</p>
        <button className="underline" onClick={() => window.location.reload()}>{t.common.retry}</button>
      </main>
    );
  }

  if (requireAdmin && !isAdmin) {
    return <Navigate to="/" replace />;
  }

  if (requireStaff && !isStaff) {
    return <Navigate to="/auth/callback" replace state={{ returnTo: location.pathname + location.search }} />;
  }

  if (staffMfaStatus === 'checking') return <PageLoading />;
  if (staffMfaStatus === 'required' || staffMfaStatus === 'unavailable') {
    return <StaffMfaChallenge key={user.id} assuranceUnavailable={staffMfaStatus === 'unavailable'} />;
  }

  return <>{children}</>;
}
