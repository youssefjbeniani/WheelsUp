import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';

export function ReminderActivity() {
  const { language, text, t } = useLanguage();
  const activity = useQuery({
    queryKey: ['school-reminder-activity'],
    staleTime: 15_000,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('reminder_deliveries')
        .select('id,kind,event_at,status,next_attempt_at,error_code,students(first_name,last_name)').order('updated_at', { ascending: false })
        .limit(12).abortSignal(signal);
      if (error?.code === 'PGRST205' || error?.code === '42P01') return null;
      if (error) throw error;
      return data;
    },
  });
  const dateFormat = new Intl.DateTimeFormat(language === 'tn' ? 'ar-TN' : 'fr-TN', {
    timeZone: 'Africa/Tunis', dateStyle: 'medium', timeStyle: 'short',
  });
  const failureDetails: Record<string, string> = {
    invalid_email: text('Adresse email invalide', 'عنوان الإيميل غالط'),
    provider_rejected: text('Email refusé par le service d’envoi', 'خدمة الإرسال رفضت الإيميل'),
    provider_unavailable: text('Service d’envoi indisponible', 'خدمة الإرسال موش متوفّرة'),
    unconfirmed: text('Envoi non confirmé', 'الإرسال ما تأكّدش'),
    no_longer_eligible: text('Rappel devenu inapplicable', 'التذكير هذا ما عادش لازم'),
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{text('Historique des rappels', 'تاريخ التذكيرات')}</CardTitle>
        <CardDescription>{text('Derniers envois et tentatives d’envoi.', 'آخر الإرساليات والمحاولات.')}</CardDescription>
      </CardHeader>
      <CardContent>
        {activity.isPending ? <p role="status">{t.common.loading}</p> : activity.isError ? (
          <div className="flex flex-wrap items-center gap-2">
            <p>{text('Historique des rappels indisponible.', 'تاريخ التذكيرات ما تحمّلش.')}</p>
            <Button variant="link" className="min-h-11" onClick={() => void activity.refetch()}>{t.common.retry}</Button>
          </div>
        ) : activity.data === null ? (
          <p className="text-muted-foreground">{text('L’historique sera disponible après la configuration du service de rappels.', 'التاريخ يتوفّر كي تتفعّل خدمة التذكيرات.')}</p>
        ) : !activity.data.length ? (
          <p className="text-muted-foreground">{text('Aucun rappel enregistré.', 'ما فما حتى تذكير تسجّل.')}</p>
        ) : (
          <ul className="divide-y">
            {activity.data.map(delivery => {
              const retryScheduled = delivery.status === 'failed' && delivery.next_attempt_at !== null;
              return (
                <li key={delivery.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                  <div>
                    <p className="font-medium">
                      {delivery.kind === 'exam' ? text('Examen', 'امتحان') : text('Leçon', 'حصّة')}
                      {delivery.students && <> · <bdi>{delivery.students.first_name} {delivery.students.last_name}</bdi></>}
                    </p>
                    <p className="text-sm text-muted-foreground"><bdi>{dateFormat.format(new Date(delivery.event_at))}</bdi></p>
                    {delivery.error_code && <p className="text-sm text-muted-foreground">{failureDetails[delivery.error_code] ?? failureDetails.unconfirmed}</p>}
                  </div>
                  <Badge variant="outline">
                    {delivery.status === 'sent' ? text('Transmis', 'تبعت') :
                      delivery.status === 'sending' ? text('En cours', 'قاعد يتبعث') :
                      retryScheduled ? text('Nouvelle tentative prévue', 'باش تعاود المحاولة') : text('Échec', 'الإرسال ما تمّش')}
                  </Badge>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
