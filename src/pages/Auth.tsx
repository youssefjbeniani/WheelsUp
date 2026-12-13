import { useEffect, useState } from 'react';
import { Navigate, Link, useLocation } from 'react-router-dom';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { supabase } from '@/integrations/supabase/client';
import { errorCode } from '@/lib/errors';
import { clearOAuthReturn, isOAuthProviderEnabled, oauthCallbackPath, rememberOAuthReturn, safeAuthReturnPath, type StaffOAuthProvider } from '@/lib/staffOAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Content as DialogContent } from '@radix-ui/react-dialog';
import { Dialog, DialogClose, DialogDescription, DialogOverlay, DialogPortal, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Loader2, X } from 'lucide-react';
import { SignUpForm } from '@/components/SignUpForm';
import { PageLoading } from '@/components/PageLoading';
import './sign-in.css';

const providers = [
  { id: 'apple', name: 'Apple' },
  { id: 'google', name: 'Google' },
] as const;

const emailSignInErrors = {
  unavailable: {
    fr: 'Le service de connexion est inaccessible. Réessayez dans un instant.',
    tn: 'خدمة الدخول ما هيش متاحة توّا. عاود جرّب بعد شوية.',
  },
  credentials: {
    fr: 'Vérifiez votre email et votre mot de passe, puis réessayez.',
    tn: 'تثبّت من الإيميل وكلمة السر وعاود المحاولة.',
  },
  confirmation: {
    fr: 'Ouvrez le lien de confirmation reçu par email, puis réessayez.',
    tn: 'حلّ رابط التأكيد اللي جاك في الإيميل وعاود جرّب.',
  },
  failed: {
    fr: 'La connexion a échoué. Réessayez.',
    tn: 'الدخول ما تمّش. عاود جرّب.',
  },
} as const;

const Auth = () => {
  const location = useLocation();
  const { user, loading, signIn } = useAuth();
  const { t, dir, language, setLanguage } = useLanguage();
  const isMobile = useIsMobile();
  const [isLoading, setIsLoading] = useState(false);
  const [pendingProvider, setPendingProvider] = useState<StaffOAuthProvider | null>(null);
  const [providerError, setProviderError] = useState('');
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [emailError, setEmailError] = useState<keyof typeof emailSignInErrors | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [creatingAccount, setCreatingAccount] = useState(false);
  const [returnedToSignIn, setReturnedToSignIn] = useState(false);
  const returnTo = safeAuthReturnPath(location.state?.returnTo);
  const busy = isLoading || pendingProvider !== null;
  const rtl = dir === 'rtl';
  const callbackFailure = location.state?.oauthFailure;
  const callbackError =
    callbackFailure === 'cancelled' ? (rtl ? 'توقّف تسجيل الدخول. تنجم تعاود المحاولة.' : 'Connexion annulée. Vous pouvez réessayer.') :
    callbackFailure === 'approval-required' ? (rtl ? 'استعمل إيميل فعّلتو المدرسة.' : 'Utilisez une adresse email approuvée par votre auto-école.') :
    callbackFailure === 'failed' ? (rtl ? 'الدخول ما تمّش. عاود جرّب.' : 'La connexion a échoué. Réessayez.') : '';

  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      clearOAuthReturn();
      setPendingProvider(null);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  if (loading) {
    return <PageLoading />;
  }

  if (user) {
    return <Navigate to={returnTo} replace />;
  }

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setIsLoading(true);
    setEmailError(null);
    try {
      const { error } = await signIn(signInEmail.trim(), signInPassword);
      if (!error) return;
      const code = errorCode(error);
      if (isAuthRetryableFetchError(error)) setEmailError('unavailable');
      else if (code === 'invalid_credentials') setEmailError('credentials');
      else if (code === 'email_not_confirmed') setEmailError('confirmation');
      else setEmailError('failed');
    } finally {
      setIsLoading(false);
    }
  };

  const signInWithProvider = async (provider: StaffOAuthProvider) => {
    if (busy) return;
    const name = provider === 'google' ? 'Google' : 'Apple';
    setProviderError('');
    setPendingProvider(provider);
    let leaving = false;
    try {
      if (!(await isOAuthProviderEnabled(provider))) {
        setProviderError(rtl
          ? `الدخول بـ ${name} مازال موش مفعّل. تنجم تدخل بالإيميل.`
          : `La connexion avec ${name} n’est pas encore activée. Vous pouvez vous connecter par email.`);
        return;
      }
      rememberOAuthReturn(returnTo);
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: new URL(oauthCallbackPath, window.location.origin).href,
          skipBrowserRedirect: true,
        },
      });
      if (error || !data.url) throw error ?? new Error('Missing sign-in URL.');
      window.location.assign(data.url);
      leaving = true;
    } catch {
      clearOAuthReturn();
      setProviderError(rtl ? 'ما نجّمناش نحلّوا صفحة الدخول. عاود جرّب.' : 'Impossible d’ouvrir la connexion. Réessayez.');
    } finally {
      if (!leaving) setPendingProvider(null);
    }
  };

  const passwordVisibilityLabel = showPassword
    ? (rtl ? 'خبّي كلمة السر' : 'Masquer le mot de passe')
    : (rtl ? 'ورّي كلمة السر' : 'Afficher le mot de passe');

  const signUpTitle = rtl ? 'اعمل حساب' : 'Créer un compte';
  const approvalMessage = rtl
    ? 'إدارة المدرسة هي اللي تفعّل دخولك للفضاء.'
    : 'Votre auto-école doit approuver votre compte pour vous donner accès au tableau de bord.';

  const wordmark = (
    <>
      <span aria-hidden="true" className="sign-in-mark" />
      <span>WheelsUp</span>
    </>
  );

  const signUpForm = (
    <SignUpForm onSignIn={() => {
      setReturnedToSignIn(true);
      setCreatingAccount(false);
    }} />
  );

  const emailForm = (
    <form onSubmit={handleSignIn} className="sign-in-form" aria-busy={isLoading}>
      <div className="sign-in-field">
        <Label htmlFor="signin-email">{t.auth.email}</Label>
        <Input
          id="signin-email"
          name="email"
          autoComplete="username"
          autoFocus={isMobile || returnedToSignIn}
          type="email"
          dir="ltr"
          className="sign-in-input"
          value={signInEmail}
          onChange={event => setSignInEmail(event.target.value)}
          aria-describedby={emailError ? 'signin-email-error' : undefined}
          required
        />
      </div>

      <div className="sign-in-field">
        <Label htmlFor="signin-password">{t.auth.password}</Label>
        <div className="sign-in-password">
          <Input
            id="signin-password"
            name="password"
            autoComplete="current-password"
            type={showPassword ? 'text' : 'password'}
            className="sign-in-input"
            value={signInPassword}
            onChange={event => setSignInPassword(event.target.value)}
            aria-describedby={emailError ? 'signin-email-error' : undefined}
            spellCheck={false}
            autoCapitalize="none"
            required
          />
          <button
            type="button"
            className="sign-in-icon-button sign-in-visibility"
            aria-label={passwordVisibilityLabel}
            aria-controls="signin-password"
            onClick={() => setShowPassword(previous => !previous)}
          >
            {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
          </button>
        </div>
      </div>

      {emailError && (
        <p id="signin-email-error" role="alert" className="sign-in-error">
          {emailSignInErrors[emailError][language]}
        </p>
      )}

      <Button type="submit" className="sign-in-submit" disabled={busy}>
        {isLoading && <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
        {isLoading ? (rtl ? 'قاعد تدخل…' : 'Connexion en cours…') : t.auth.signIn}
      </Button>

      <div className="sign-in-email-links">
        <Link to="/forgot-password" className="sign-in-recovery">
          {rtl ? 'نسيت كلمة السر؟' : 'Mot de passe oublié ?'}
        </Link>

        <button type="button" className="sign-in-recovery" disabled={busy} onClick={() => {
          setSignInPassword('');
          setEmailError(null);
          setShowPassword(false);
          setCreatingAccount(true);
        }}>
          {signUpTitle}
        </button>
      </div>
    </form>
  );

  return (
    <main className="sign-in-page sign-in-auth" dir={dir}>
      <header className="sign-in-top sign-in-auth-visual">
        <span className="sign-in-wordmark sign-in-auth-brand" dir="ltr">{wordmark}</span>
        <div className="sign-in-header-actions">
          <Link to="/welcome" className="sign-in-return sign-in-return--welcome">
            {rtl ? <ArrowRight aria-hidden="true" size={18} /> : <ArrowLeft aria-hidden="true" size={18} />}
            {rtl ? 'ارجع للموقع' : 'Retour au site'}
          </Link>
          <button type="button" className="sign-in-return sign-in-return--welcome"
            aria-label={rtl ? 'بدّل للفرنسية' : 'Passer au tunisien'}
            onClick={() => setLanguage(rtl ? 'fr' : 'tn')}>
            {rtl ? 'FR' : 'تونسي'}
          </button>
        </div>
      </header>

      <div className="sign-in-stage">
        <section aria-labelledby={isMobile ? 'sign-in-title' : 'sign-in-desktop-title'} className="sign-in-choice">
          <h1 id="sign-in-title" dir="ltr" className="sign-in-wordmark sign-in-mobile-heading">{wordmark}</h1>
          <header className="sign-in-desktop-heading">
            <h1 id="sign-in-desktop-title">{creatingAccount ? signUpTitle : t.auth.signIn}</h1>
            <p>{creatingAccount ? approvalMessage : (rtl ? 'فضاء مدرسة السياقة' : 'Espace auto-école')}</p>
          </header>

          {(isMobile || !creatingAccount) && (
            <div role="group" aria-label={rtl ? 'طرق تسجيل الدخول' : 'Méthodes de connexion'} className="sign-in-methods">
              <div className="sign-in-providers">
                {providers.map(({ id, name }) => (
                  <Button
                    key={id}
                    type="button"
                    variant="outline"
                    className={`sign-in-provider sign-in-provider--${id}`}
                    aria-busy={pendingProvider === id}
                    disabled={busy}
                    onClick={() => void signInWithProvider(id)}
                  >
                    <span className="sign-in-provider-icon">
                      {pendingProvider === id ? (
                        <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      ) : id === 'apple' ? (
                        <span className="sign-in-apple-mark" aria-hidden="true" />
                      ) : (
                        <img src="/sign-in/google.png" alt="" width={200} height={204} />
                      )}
                    </span>
                    <span><span className="sign-in-provider-verb">{rtl ? 'كمّل بـ' : 'Continuer avec'}{' '}</span><bdi>{name}</bdi></span>
                  </Button>
                ))}
              </div>

              {isMobile && (
                <Dialog onOpenChange={open => {
                  if (!open) {
                    setCreatingAccount(false);
                    setSignInPassword('');
                    setShowPassword(false);
                    setEmailError(null);
                  }
                }}>
                  <DialogTrigger asChild>
                    <Button type="button" variant="ghost" className="sign-in-email-trigger" disabled={pendingProvider !== null}>
                      {rtl ? 'كمّل بالإيميل' : 'Continuer par email'}
                    </Button>
                  </DialogTrigger>

                  <DialogPortal>
                    <DialogOverlay className="sign-in-scrim" />
                    <DialogContent dir={dir} aria-describedby={creatingAccount ? 'email-signup-description' : undefined} className="sign-in-dialog">
                      {creatingAccount ? (
                        <>
                          <DialogTitle className="sign-in-dialog-title sign-in-signup-title">
                            {signUpTitle}
                          </DialogTitle>
                          <DialogDescription id="email-signup-description" className="sign-in-help sign-in-signup-intro">
                            {approvalMessage}
                          </DialogDescription>
                          {signUpForm}
                        </>
                      ) : (
                        <>
                          <DialogTitle className="sign-in-dialog-title">
                            {rtl ? 'الدخول بالإيميل' : 'Connexion par email'}
                          </DialogTitle>
                          {emailForm}
                        </>
                      )}

                      <DialogClose className="sign-in-icon-button sign-in-close" aria-label={rtl ? 'سكّر' : 'Fermer'}>
                        <X aria-hidden="true" size={20} />
                      </DialogClose>
                    </DialogContent>
                  </DialogPortal>
                </Dialog>
              )}
            </div>
          )}

          {!isMobile && (
            <div className="sign-in-desktop-email">
              {!creatingAccount && <p className="sign-in-divider">{rtl ? 'وإلا بالإيميل' : 'Ou par email'}</p>}
              {creatingAccount ? signUpForm : emailForm}
            </div>
          )}

          {(providerError || callbackError) && <p role="alert" className="sign-in-error">{providerError || callbackError}</p>}
        </section>
      </div>
    </main>
  );
};

export default Auth;
