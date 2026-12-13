import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { ArrowLeft, ArrowRight, Loader2, MailCheck } from 'lucide-react';
import './sign-in.css';

export default function PasswordRecovery() {
  const change = useLocation().pathname === '/reset-password';
  const { passwordRecovery, loading, signOut } = useAuth();
  const { language, dir } = useLanguage();
  const fr = language === 'fr';
  const navigate = useNavigate();
  const [value, setValue] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const title = change ? (fr ? 'Nouveau mot de passe' : 'كلمة سر جديدة') : (fr ? 'Mot de passe oublié' : 'نسيت كلمة السر');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setMessage('');
    if (change && (value.length < 12 || value !== confirm)) {
      setError(fr ? 'Utilisez au moins 12 caractères et confirmez le mot de passe.' : 'استعمل 12 حرف ولا أكثر وأكّد كلمة السر.');
      return;
    }
    setBusy(true);
    try {
      if (change) {
        const result = await supabase.auth.updateUser({ password: value });
        if (result.error) throw result.error;
        if (await signOut()) navigate('/auth', { replace: true });
      } else {
        const result = await supabase.auth.resetPasswordForEmail(value.trim(), { redirectTo: window.location.origin + '/reset-password' });
        if (result.error) throw result.error;
        setMessage(fr ? 'Si un compte correspond, vous recevrez un lien.' : 'كان الحساب موجود، تو يوصلك رابط.');
      }
    } catch {
      setError(fr ? 'Demande impossible. Réessayez ou contactez l’administration.' : 'الطلب ما تعدّاش. عاود جرّب أو كلّم الإدارة.');
    } finally {
      setBusy(false);
    }
  }

  const description = change
    ? (fr ? 'Choisissez un mot de passe d’au moins 12 caractères.' : 'اختار كلمة سر فيها 12 حرف ولا أكثر.')
    : (fr ? 'Saisissez l’adresse email associée à votre compte pour recevoir un lien de réinitialisation.' : 'اكتب الإيميل متاع حسابك باش يوصلك رابط تبديل كلمة السر.');

  return (
    <main dir={dir} className="sign-in-page sign-in-recovery-page">
      <header className="sign-in-top">
        <Link to="/auth" className="sign-in-return">
          {fr ? <ArrowLeft aria-hidden="true" size={18} /> : <ArrowRight aria-hidden="true" size={18} />}
          {fr ? 'Retour à la connexion' : 'ارجع للدخول'}
        </Link>
        <span className="sign-in-wordmark sign-in-small-wordmark" dir="ltr">
          <span aria-hidden="true" className="sign-in-mark" />
          <span>WheelsUp</span>
        </span>
      </header>

      <div className="sign-in-stage">
        <section aria-labelledby="recovery-title" className="sign-in-recovery-layout">
          <div className="sign-in-recovery-intro">
            <h1 id="recovery-title">{title}</h1>
            {(!change || passwordRecovery) && <p>{description}</p>}
          </div>

          <div className="sign-in-recovery-content">
            {change && loading ? (
              <p role="status">{fr ? 'Vérification du lien…' : 'نتثبتوا من الرابط…'}</p>
            ) : change && !passwordRecovery ? (
              <div className="sign-in-form">
                <p role="alert" className="sign-in-error">{fr ? 'Lien invalide ou expiré.' : 'الرابط غالط أو وفى.'}</p>
                <Button asChild className="sign-in-submit">
                  <Link to="/forgot-password">{fr ? 'Demander un nouveau lien' : 'اطلب رابط جديد'}</Link>
                </Button>
              </div>
            ) : (
              <form className="sign-in-form" onSubmit={submit} aria-busy={busy}>
                <div className="sign-in-field">
                  <Label htmlFor="recovery-value">{change ? title : (fr ? 'Email' : 'الإيميل')}</Label>
                  <Input
                    id="recovery-value"
                    name={change ? 'new-password' : 'email'}
                    className="sign-in-input"
                    type={change ? 'password' : 'email'}
                    autoComplete={change ? 'new-password' : 'email'}
                    dir={change ? undefined : 'ltr'}
                    required
                    minLength={change ? 12 : undefined}
                    value={value}
                    onChange={event => setValue(event.target.value)}
                  />
                </div>

                {change && (
                  <div className="sign-in-field">
                    <Label htmlFor="recovery-confirm">{fr ? 'Confirmer le mot de passe' : 'أكّد كلمة السر'}</Label>
                    <Input
                      id="recovery-confirm"
                      name="confirm-password"
                      className="sign-in-input"
                      type="password"
                      autoComplete="new-password"
                      required
                      value={confirm}
                      onChange={event => setConfirm(event.target.value)}
                    />
                  </div>
                )}

                {error && <p role="alert" className="sign-in-error">{error}</p>}
                <Button type="submit" disabled={busy} className="sign-in-submit">
                  {busy && <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
                  {busy
                    ? (fr ? (change ? 'Enregistrement…' : 'Envoi en cours…') : (change ? 'قاعد نحفظ…' : 'قاعد نبعث…'))
                    : change ? (fr ? 'Enregistrer' : 'احفظ') : (fr ? 'Envoyer le lien' : 'ابعث الرابط')}
                </Button>
                {message && (
                  <p role="status" className="sign-in-recovery-status">
                    <MailCheck aria-hidden="true" size={20} /> {message}
                  </p>
                )}
              </form>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
