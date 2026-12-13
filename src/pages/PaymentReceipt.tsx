import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Printer } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import { formatTnd } from '@/lib/school';
import './payment-receipt.css';

export default function PaymentReceipt() {
  const { paymentId = '' } = useParams();
  const validId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(paymentId);
  const { t, language, dir, text } = useLanguage();
  const title = text('Reçu de paiement', 'وصل خلاص');
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ['payments', 'receipt', paymentId],
    enabled: validId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const payment = await supabase.from('payment_directory')
        .select('id, student_first_name, student_last_name, amount, payment_type, payment_date, paid_on, receipt_number, description')
        .eq('id', paymentId).eq('status', 'completed').abortSignal(signal).maybeSingle();
      if (payment.error) throw payment.error;
      if (!payment.data) return null;
      const school = await supabase.rpc('school_contact').abortSignal(signal).maybeSingle();
      if (school.error) throw school.error;
      return { payment: payment.data, school: school.data };
    },
  });

  const methods: Record<string, string> = {
    cash: t.payments.cash, card: t.payments.card, bank_transfer: t.payments.bankTransfer, check: t.payments.check,
  };
  const ready = data && !isFetching && !isError;
  const receiptDate = data?.payment.paid_on ?? data?.payment.payment_date;

  return (
    <main className="payment-receipt" dir={dir} aria-labelledby="receipt-title">
      <nav className="receipt-toolbar" aria-label={title}>
        <Button asChild variant="ghost" className="min-h-11">
          <Link to="/payments">
            <ArrowLeft aria-hidden="true" className="rtl:rotate-180" />
            {t.payments.title}
          </Link>
        </Button>
        {ready && <Button className="min-h-11" onClick={() => window.print()}>
          <Printer aria-hidden="true" />{text('Imprimer ou enregistrer en PDF', 'اطبع ولا سجّل PDF')}
        </Button>}
      </nav>

      {ready ? (
        <article className="receipt-sheet">
          <header className="receipt-sheet-header">
            <div>
              <h1 id="receipt-title">{title}</h1>
              <p className="receipt-reference"><bdi>{data.payment.receipt_number?.trim() || data.payment.id}</bdi></p>
            </div>
            <div className="receipt-issuer">
              <strong>{data.school?.school_name || 'WheelsUp'}</strong>
              {data.school?.address && <p>{data.school.address}</p>}
              {data.school?.phone && <p><bdi>{data.school.phone}</bdi></p>}
            </div>
          </header>
          <dl className="receipt-details">
            <div>
              <dt>{t.payments.student}</dt>
              <dd><bdi>{[data.payment.student_first_name, data.payment.student_last_name].filter(Boolean).join(' ') || '—'}</bdi></dd>
            </div>
            <div>
              <dt>{t.payments.paymentDate}</dt>
              <dd><bdi>{receiptDate ? new Intl.DateTimeFormat(language === 'tn' ? 'ar-TN' : 'fr-TN', {
                dateStyle: 'long', timeZone: 'UTC',
              }).format(new Date(receiptDate)) : '—'}</bdi></dd>
            </div>
            <div>
              <dt>{t.payments.paymentType}</dt>
              <dd>{methods[data.payment.payment_type ?? ''] ?? '—'}</dd>
            </div>
            {data.payment.description && <div>
              <dt>{t.payments.description}</dt>
              <dd>{data.payment.description}</dd>
            </div>}
            <div className="receipt-total">
              <dt>{text('Montant payé', 'المبلغ المدفوع')}</dt>
              <dd><bdi>{formatTnd(Number(data.payment.amount), language)}</bdi></dd>
            </div>
          </dl>
        </article>
      ) : (
        <section className="receipt-sheet space-y-3">
          <h1 id="receipt-title">{title}</h1>
          {isFetching ? <p role="status">{t.common.loading}</p> : isError ? (
            <>
              <p role="alert">{text('Le reçu n’a pas pu être chargé.', 'الوصل ما تحمّلش.')}</p>
              <Button variant="outline" onClick={() => void refetch()}>{t.common.retry}</Button>
            </>
          ) : <p>{text('Un reçu est disponible une fois le paiement terminé.', 'تنجم تطبع الوصل كي يكمّل الخلاص.')}</p>}
        </section>
      )}
    </main>
  );
}
