import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';

interface TotpSetup {
  id: string;
  qrCode: string;
  secret: string;
}

export function StaffMfaChallenge({ assuranceUnavailable }: { assuranceUnavailable: boolean }) {
  const { signOut } = useAuth();
  const { text, dir, t } = useLanguage();
  const [factorId, setFactorId] = useState<string | null>();
  const [setup, setSetup] = useState<TotpSetup>();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<'load' | 'setup' | 'code'>();

  useEffect(() => {
    if (assuranceUnavailable) return;
    let active = true;
    void supabase.auth.mfa.listFactors().then(({ data, error: failure }) => {
      if (!active) return;
      if (failure) setError('load');
      else setFactorId(data.totp[0]?.id ?? null);
    }).catch(() => { if (active) setError('load'); });
    return () => { active = false; };
  }, [assuranceUnavailable]);

  const enroll = async () => {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const { data, error: failure } = await supabase.auth.mfa.enroll({ factorType: 'totp' });
      if (failure) throw failure;
      setSetup({ id: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
    } catch {
      setError('setup');
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const id = setup?.id ?? factorId;
    if (!id || busy || !/^\d{6}$/.test(code)) return;
    setBusy(true);
    setError(undefined);
    try {
      const { error: failure } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code });
      if (failure) throw failure;
      setCode('');
      setSetup(undefined);
    } catch {
      setError('code');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main dir={dir} aria-labelledby="staff-mfa-title" className="grid min-h-dvh place-items-center bg-background p-5 text-foreground">
      <Card className="w-full max-w-md">
        <CardHeader>
          <h1 id="staff-mfa-title" className="text-2xl font-semibold tracking-tight">{text('Vérification en deux étapes', 'تثبّت على مرحلتين')}</h1>
        </CardHeader>
        <CardContent className="space-y-4" aria-busy={busy}>
          {assuranceUnavailable || error === 'load' ? (
            <div className="space-y-3">
              <p role="alert">{text('Impossible de vérifier votre session.', 'ما نجّمناش نتثبّتوا من الجلسة متاعك.')}</p>
              <Button className="min-h-11" onClick={() => window.location.reload()}>{t.common.retry}</Button>
            </div>
          ) : factorId === undefined ? (
            <p role="status">{t.common.loading}</p>
          ) : (
            <>
              {setup && (
                <div className="space-y-2">
                  <p>{text('Scannez ce code avec votre application d’authentification.', 'سكانّي الكود هذا بتطبيقة التثبّت متاعك.')}</p>
                  <img className="mx-auto size-40 rounded bg-white p-2" src={setup.qrCode}
                    alt={text('Code QR de configuration', 'كود QR باش تفعّل التثبّت')} />
                  <details>
                    <summary className="cursor-pointer">{text('Afficher la clé de configuration', 'ورّي مفتاح التفعيل')}</summary>
                    <bdi className="break-all font-mono" dir="ltr">{setup.secret}</bdi>
                  </details>
                </div>
              )}
              {factorId || setup ? (
                <form className="space-y-3" onSubmit={submit}>
                  <Label htmlFor="staff-mfa-code">{text('Code à 6 chiffres', 'كود فيه 6 أرقام')}</Label>
                  <Input id="staff-mfa-code" inputMode="numeric" autoComplete="one-time-code"
                    className="min-h-11 font-mono" dir="ltr" required maxLength={6}
                    value={code} onChange={event => setCode(event.target.value.replace(/[^0-9]/g, ''))} />
                  {error === 'code' && <p role="alert" className="text-destructive">{text('Code incorrect ou expiré. Réessayez.', 'الكود غالط ولا وفى. عاود جرّب.')}</p>}
                  <Button className="min-h-11 w-full" disabled={busy || code.length !== 6} type="submit">
                    {text('Vérifier', 'تثبّت')}
                  </Button>
                </form>
              ) : (
                <div className="space-y-3">
                  <p>{text('Configurez une application d’authentification pour accéder à votre espace de travail.', 'فعّل تطبيقة التثبّت باش تدخل لفضاء الخدمة متاعك.')}</p>
                  {error === 'setup' && <p role="alert" className="text-destructive">{text('Configuration indisponible. Réessayez.', 'التفعيل موش متاح توّا. عاود جرّب.')}</p>}
                  <Button className="min-h-11 w-full" disabled={busy} onClick={() => void enroll()}>
                    {text('Configurer l’authentification', 'فعّل التثبّت')}
                  </Button>
                </div>
              )}
            </>
          )}
          <Button variant="ghost" className="min-h-11 w-full" disabled={busy} onClick={() => void signOut()}>
            {text('Se déconnecter', 'اخرج من الحساب')}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
