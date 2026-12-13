import { useState } from 'react';
import type { FormEvent } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { oauthCallbackPath } from '@/lib/staffOAuth';

const minPasswordLength = 12;

export function SignUpForm({ onSignIn }: { onSignIn: () => void }) {
  const { t, dir } = useLanguage();
  const rtl = dir === 'rtl';
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const title = rtl ? 'اعمل حساب' : 'Créer un compte';
  const genericError = rtl ? 'ما نجّمنيش نعملوا الحساب. عاود جرّب.' : 'Impossible de créer le compte. Réessayez.';

  async function handleSignUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const values = new FormData(event.currentTarget);
    const fullName = String(values.get('full-name') ?? '').trim();
    const email = String(values.get('email') ?? '').trim();
    const password = String(values.get('password') ?? '');
    if (!fullName || !email || password.length < minPasswordLength) {
      setError(rtl ? 'كمّل الخانات واختار كلمة سر فيها 12 حرف على الأقل.' : 'Renseignez tous les champs et choisissez un mot de passe d’au moins 12 caractères.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const { error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
          emailRedirectTo: new URL(oauthCallbackPath, window.location.origin).href,
        },
      });

      if (!authError || authError.code === 'user_already_exists' || authError.code === 'email_exists') {
        setSuccess(true);
      } else if (authError.code === 'signup_disabled' || authError.code === 'email_provider_disabled') {
        setError(rtl ? 'التسجيل موش مفتوح توّا. كلّم إدارة المدرسة.' : 'Les inscriptions sont fermées pour le moment. Contactez votre auto-école.');
      } else if (authError.code === 'weak_password') {
        setError(rtl ? 'اختار كلمة سر أقوى.' : 'Choisissez un mot de passe plus difficile à deviner.');
      } else if (authError.code === 'over_email_send_rate_limit' || authError.code === 'over_request_rate_limit') {
        setError(rtl ? 'برشة محاولات. استنّى شوية وعاود جرّب.' : 'Trop de tentatives. Patientez un moment avant de réessayer.');
      } else if (authError.code === 'email_address_not_authorized') {
        setError(rtl ? 'ما نجّمنيش نبعثوا تأكيد للإيميل هذا. كلّم إدارة المدرسة.' : 'Le service de confirmation ne peut pas envoyer d’email à cette adresse. Contactez votre auto-école.');
      } else {
        setError(genericError);
      }
    } catch {
      setError(genericError);
    } finally {
      setSubmitting(false);
    }
  }

  const backLabel = rtl ? 'ارجع للدخول' : 'Retour à la connexion';

  return (
    <>
      {success ? (
        <div className="sign-in-form">
          <p role="status" className="sign-in-help">
            {rtl
              ? 'تثبّت من الإيميل متاعك. إذا العنوان ينجم يتسجّل، تو يوصلك رابط تأكيد.'
              : 'Vérifiez votre boîte de réception. Si cette adresse peut être inscrite, vous recevrez un lien de confirmation.'}
          </p>
          <Button type="button" className="sign-in-submit" onClick={onSignIn}>{backLabel}</Button>
        </div>
      ) : (
        <form className="sign-in-form" onSubmit={handleSignUp} aria-busy={submitting}>
          <div className="sign-in-field">
            <Label htmlFor="signup-name">{rtl ? 'الاسم واللقب' : 'Nom complet'}</Label>
            <Input id="signup-name" className="sign-in-input" name="full-name" autoComplete="name" maxLength={100} autoFocus required />
          </div>
          <div className="sign-in-field">
            <Label htmlFor="signup-email">{t.auth.email}</Label>
            <Input id="signup-email" className="sign-in-input" name="email" type="email" autoComplete="email" dir="ltr" required />
          </div>
          <div className="sign-in-field">
            <Label htmlFor="signup-password">{t.auth.password}</Label>
            <div className="sign-in-password">
              <Input id="signup-password" name="password" className="sign-in-input" type={showPassword ? 'text' : 'password'}
                autoComplete="new-password" minLength={minPasswordLength} aria-describedby="signup-password-rule"
                spellCheck={false} autoCapitalize="none" required />
              <button type="button" className="sign-in-icon-button sign-in-visibility" aria-controls="signup-password"
                aria-label={showPassword ? (rtl ? 'خبّي كلمة السر' : 'Masquer le mot de passe') : (rtl ? 'ورّي كلمة السر' : 'Afficher le mot de passe')}
                onClick={() => setShowPassword(visible => !visible)}>
                {showPassword ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
              </button>
            </div>
            <p id="signup-password-rule" className="sign-in-help">{rtl ? '12 حرف على الأقل.' : '12 caractères minimum.'}</p>
          </div>
          {error && <p role="alert" className="sign-in-error">{error}</p>}
          <Button type="submit" className="sign-in-submit" disabled={submitting}>
            {submitting && <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
            {submitting ? (rtl ? 'قاعد يتسجّل…' : 'Création du compte…') : title}
          </Button>
          <button type="button" className="sign-in-recovery" onClick={onSignIn} disabled={submitting}>
            {backLabel}
          </button>
        </form>
      )}
    </>
  );
}
