import { useEffect, useState } from 'react';
import { useLanguage } from '@/contexts/LanguageContext';
import './page-loading.css';

export function PageLoading({ withinDashboard = false }: { withinDashboard?: boolean }) {
  const { dir, text, t } = useLanguage();
  const [slow, setSlow] = useState(false);
  const Container = withinDashboard ? 'div' : 'main';

  useEffect(() => {
    if (withinDashboard) return;
    const timer = window.setTimeout(() => setSlow(true), 15_000);
    return () => window.clearTimeout(timer);
  }, [withinDashboard]);

  return (
    <Container className={withinDashboard ? 'page-loading page-loading--dashboard' : 'page-loading'} dir={dir}>
      <div className="page-loading-content">
        <div className="page-loading-brand" dir="ltr">
          <span className="page-loading-mark" aria-hidden="true" />
          <span>WheelsUp</span>
        </div>
        <div className="page-loading-track" aria-hidden="true" />
        <p role="status" lang={dir === 'rtl' ? 'ar-TN' : 'fr'}>
          {slow
            ? text('Le chargement prend plus de temps que prévu.', 'التحميل طول أكثر من العادة.')
            : text('Chargement…', 'قاعد يتحمّل…')}
        </p>
        {slow && (
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => window.location.reload()}>
            {t.common.retry}
          </button>
        )}
      </div>
    </Container>
  );
}
