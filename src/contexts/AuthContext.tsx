import { UserFacingError } from '@/lib/errors';
import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import { useLanguage } from '@/contexts/LanguageContext';

interface UserProfile {
  id: string;
  user_id: string;
  full_name: string;
  phone: string | null;
  avatar_url: string | null;
}

interface UserRole {
  role: 'admin' | 'instructor' | 'user';
}

type StaffMfaStatus = 'ready' | 'checking' | 'required' | 'unavailable';
const requireStaffMfa = import.meta.env.VITE_REQUIRE_STAFF_MFA !== 'false';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: UserProfile | null;
  roles: UserRole[];
  isAdmin: boolean;
  isInstructor: boolean;
  isStaff: boolean;
  staffMfaStatus: StaffMfaStatus;
  loading: boolean;
  accessError: boolean;
  passwordRecovery: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<boolean>;
  updateProfile: (values: { full_name: string; phone: string | null }) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [roles, setRoles] = useState<UserRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [accessError, setAccessError] = useState(false);
  const [staffAssurance, setStaffAssurance] = useState<{ token: string; status: StaffMfaStatus }>();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { text } = useLanguage();

  useEffect(() => {
    let principal: string | null | undefined;
    let controller: AbortController | undefined;
    let scheduled: ReturnType<typeof setTimeout> | undefined;

    async function loadAccess(userId: string, signal: AbortSignal) {
      try {
        const [profileResult, rolesResult] = await Promise.all([
          supabase.from('profiles').select('*').eq('user_id', userId).abortSignal(signal).maybeSingle(),
          supabase.from('user_roles').select('role').eq('user_id', userId).abortSignal(signal),
        ]);
        if (signal.aborted) return;
        if (rolesResult.error) throw rolesResult.error;
        setProfile(profileResult.data);
        setRoles(rolesResult.data);
      } catch {
        if (!signal.aborted) setAccessError(true);
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, newSession) => {
        if (event === "PASSWORD_RECOVERY") setPasswordRecovery(true);
        if (event === "SIGNED_OUT" || event === "USER_UPDATED") setPasswordRecovery(false);
        const next = newSession?.user.id ?? null;
        setSession(newSession);
        setUser(newSession?.user ?? null);
        if (next === principal) return;

        principal = next;
        clearTimeout(scheduled);
        controller?.abort();
        queryClient.clear();
        setProfile(null);
        setRoles([]);
        setAccessError(false);
        setLoading(Boolean(next));
        if (next) {
          const signal = (controller = new AbortController()).signal;
          // The auth callback must return before starting another Supabase request.
          scheduled = setTimeout(() => void loadAccess(next, signal), 0);
        }
      }
    );

    return () => {
      subscription.unsubscribe();
      clearTimeout(scheduled);
      controller?.abort();
    };
  }, [queryClient]);

  const signIn = async (email: string, password: string) => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      
      if (error) return { error };
      
      toast({
        title: text('Connexion réussie', 'دخلت للحساب'),
        description: text('Bienvenue !', 'مرحبا بيك!'),
      });
      
      return { error: null };
    } catch (error) {
      return { error: error as Error };
    }
  };

  const signOut = async () => {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) {
      toast({ title: text('Déconnexion impossible', 'ما نجّمناش نخرّجوك من الحساب'), description: text('Réessayez.', 'عاود جرّب.'), variant: 'destructive' });
      return false;
    }
    toast({
      title: text('Déconnexion', 'خرجت من الحساب'),
      description: text('À bientôt !', 'إلى اللّقاء!'),
    });
    return true;
  };

  const updateProfile: AuthContextType['updateProfile'] = async values => {
    if (!user) throw new UserFacingError(text('Connectez-vous pour modifier votre profil.', 'ادخل لحسابك باش تبدّل معلوماتك.'));
    const { data, error } = await supabase.from('profiles').update(values)
      .eq('user_id', user.id).select('*').single();
    if (error) throw error;
    setProfile(current => current?.user_id === data.user_id ? data : current);
  };

  const isAdmin = roles.some(r => r.role === 'admin');
  const isInstructor = roles.some(r => r.role === 'instructor');
  const isStaff = isAdmin || isInstructor;
  const staffToken = requireStaffMfa && isStaff ? session?.access_token : undefined;
  const staffMfaStatus = !staffToken ? 'ready' : staffAssurance?.token === staffToken ? staffAssurance.status : 'checking';

  useEffect(() => {
    if (!staffToken) return;
    let active = true;
    void supabase.auth.mfa.getAuthenticatorAssuranceLevel(staffToken).then(({ data, error }) => {
      if (!active) return;
      const status = error ? 'unavailable' : data.currentLevel === 'aal2' ? 'ready' : 'required';
      if (status === 'required') queryClient.clear();
      setStaffAssurance({ token: staffToken, status });
    }).catch(() => {
      if (active) setStaffAssurance({ token: staffToken, status: 'unavailable' });
    });
    return () => { active = false; };
  }, [staffToken, queryClient]);

  const value: AuthContextType = {
    user,
    session,
    profile,
    roles,
    isAdmin,
    isInstructor,
    isStaff,
    staffMfaStatus,
    loading,
    accessError,
    passwordRecovery,
    signIn,
    signOut,
    updateProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
