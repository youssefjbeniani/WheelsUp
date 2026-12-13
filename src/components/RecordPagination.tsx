import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { useLanguage } from '@/contexts/LanguageContext';

export const recordsPerPage = 24;

export function RecordPagination({ page, total, onChange }: { page: number; total: number | undefined; onChange: (page: number) => void }) {
  const { language } = useLanguage();
  const french = language === 'fr';
  const lastPage = total === undefined ? null : Math.max(0, Math.ceil(total / recordsPerPage) - 1);

  useEffect(() => {
    if (lastPage !== null && page > lastPage) onChange(lastPage);
  }, [page, lastPage, onChange]);

  if (lastPage === null || lastPage === 0 || page > lastPage) return null;
  return (
    <nav aria-label={french ? 'Pagination des résultats' : 'صفحات النتائج'} className="flex flex-wrap items-center justify-center gap-2">
      <Button variant="outline" onClick={() => onChange(page - 1)} disabled={page === 0}>{french ? 'Précédent' : 'السابق'}</Button>
      <p className="px-2 text-sm" aria-live="polite">{page + 1} / {lastPage + 1}</p>
      <Button variant="outline" onClick={() => onChange(page + 1)} disabled={page >= lastPage}>{french ? 'Suivant' : 'التالي'}</Button>
    </nav>
  );
}
