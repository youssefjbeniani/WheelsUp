import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock3, Loader2, LogOut, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import '@/pages/sign-in.css';

interface AccountActivationProps {
  email?: string;
  switching: boolean;
  onSwitchAccount: () => void;
}

export function AccountActivation({ email, switching, onSwitchAccount }: AccountActivationProps) {
  const { language, dir } = useLanguage();
  const french = language === 'fr';
  const BackArrow = french ? ArrowLeft : ArrowRight;

  return (
    <main dir={dir} className="sign-in-page account-activation">
      <header className="sign-in-top account-activation-top">
        <span className="sign-in-wordmark sign-in-small-wordmark" dir="ltr">
          <span aria-hidden="true" className="sign-in-mark" />
          <span>WheelsUp</span>
        </span>
        <Link to="/welcome" className="sign-in-return sign-in-return--welcome">
          <BackArrow aria-hidden="true" size={17} />
          {french ? 'Retour au site' : 'ارجع للموقع'}
        </Link>
      </header>

      <div className="account-activation-layout">
        <div className="account-activation-visual" aria-hidden="true" />

        <section className="account-activation-content" aria-labelledby="activation-title">
          <div className="account-activation-icon" aria-hidden="true"><Clock3 size={25} strokeWidth={1.75} /></div>
          <h1 id="activation-title">{french ? 'Compte en attente d’activation' : 'الحساب مازال يستنّى التفعيل'}</h1>
          <p className="account-activation-note">
            {french
              ? 'Contactez l’administration de votre auto-école pour faire activer votre accès.'
              : 'كلّم إدارة مدرسة السياقة باش تفعّل حسابك.'}
          </p>

          {email && (
            <div className="account-activation-account">
              <UserRound size={20} strokeWidth={1.75} aria-hidden="true" />
              <div>
                <p>{french ? 'Compte connecté' : 'الحساب اللي دخلت بيه'}</p>
                <bdi>{email}</bdi>
              </div>
            </div>
          )}

          <Button className="account-activation-action" onClick={onSwitchAccount} disabled={switching} aria-busy={switching}>
            {switching
              ? (french ? 'Déconnexion…' : 'قاعد نخرج…')
              : (french ? 'Utiliser un autre compte' : 'استعمل حساب آخر')}
            {switching
              ? <Loader2 size={17} aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              : <LogOut size={17} aria-hidden="true" className="account-activation-exit" />}
          </Button>
        </section>
      </div>
    </main>
  );
}
