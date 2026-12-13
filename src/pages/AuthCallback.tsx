import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AccountActivation } from '@/components/AccountActivation';
import { PageLoading } from '@/components/PageLoading';
import { useAuth } from '@/contexts/AuthContext';
import { clearOAuthReturn, readOAuthFailure, readOAuthReturn, safeAuthReturnPath } from '@/lib/staffOAuth';

export default function AuthCallback() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading, isStaff, accessError, signOut } = useAuth();
  const [returnTo] = useState(() => location.state?.returnTo ? safeAuthReturnPath(location.state.returnTo) : readOAuthReturn());
  const [switching, setSwitching] = useState(false);
  const failure = readOAuthFailure(location.search, location.hash);

  useEffect(() => {
    if (!loading) clearOAuthReturn();
  }, [loading]);

  const switchAccount = async () => {
    setSwitching(true);
    try {
      if (await signOut()) navigate('/auth', { replace: true, state: { returnTo } });
    } finally {
      setSwitching(false);
    }
  };

  if (loading) {
    return <PageLoading />;
  }

  if (!user) {
    return <Navigate to="/auth" replace state={{ returnTo, oauthFailure: failure ?? 'failed' }} />;
  }

  if (isStaff || accessError) return <Navigate to={returnTo} replace />;

  return <AccountActivation email={user.email} switching={switching} onSwitchAccount={() => void switchAccount()} />;
}
