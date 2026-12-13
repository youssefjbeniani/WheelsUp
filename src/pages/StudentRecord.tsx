import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { StudentProfileCard } from '@/components/StudentProfileCard';
import { useLanguage } from '@/contexts/LanguageContext';
import { supabase } from '@/integrations/supabase/client';

export default function StudentRecord() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const { t, language } = useLanguage();
  const { data: student, isPending, isError } = useQuery({
    queryKey: ['student-record', id],
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('students').select('*').eq('id', id).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  return <div className="admin-page admin-record">
    <Link to="/students" className="admin-back-link"><ArrowLeft className="admin-directional-icon h-4 w-4" aria-hidden="true" />{t.students.title}</Link>
    {isPending ? <p role="status">{t.common.loading}</p> : student ?
      <StudentProfileCard key={id + ':' + params.get('tab')} standalone initialTab={params.get('tab') ?? undefined}
        student={student} open onOpenChange={() => undefined} /> :
      <p role="alert">{isError ? (language === 'tn' ? 'الملف ما تحمّلش.' : 'Impossible de charger la fiche.') : (language === 'tn' ? 'التلميذ ماهوش موجود.' : 'Élève introuvable.')}</p>}
  </div>;
}
