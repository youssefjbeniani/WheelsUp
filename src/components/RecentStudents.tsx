import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { arTN, fr } from 'date-fns/locale';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';

export function RecentStudents() {
  const { data: students = [], isLoading, isError } = useQuery({
    queryKey: ['recent-students'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('students')
        .select('id, first_name, last_name, registration_date, status, license_type')
        .order('created_at', { ascending: false })
        .limit(5);

      if (error) throw error;
      return data || [];
    },
  });

  const { language, t } = useLanguage();
  const arabic = language === 'tn';
  const statuses: Record<string, string> = {
    active: arabic ? 'ناشط' : 'Actif',
    inactive: arabic ? 'موش ناشط' : 'Inactif',
    graduated: arabic ? 'متخرّج' : 'Diplômé',
    suspended: arabic ? 'موش ناشط' : 'Suspendu',
  };

  return (
    <section className="dashboard-panel" aria-labelledby="recent-students-title">
      <header className="dashboard-panel-header">
        <h2 id="recent-students-title">{arabic ? 'آخر التلامذة المسجّلين' : 'Élèves récents'}</h2>
      </header>

      {isError ? (
        <p className="dashboard-notice" role="alert">{arabic ? 'قائمة التلامذة موش متوفّرة.' : 'Liste des élèves indisponible.'}</p>
      ) : isLoading ? (
        <p className="dashboard-notice" role="status">{t.common.loading}</p>
      ) : students.length === 0 ? (
        <p className="dashboard-notice">{arabic ? 'ما فماش تلامذة' : 'Aucun élève'}</p>
      ) : (
        <ul className="dashboard-records">
          {students.map(student => (
            <li key={student.id}>
              <div>
                <strong><bdi>{student.first_name} {student.last_name}</bdi></strong>
                <p>{arabic ? 'رخصة' : 'Permis'} <bdi>{student.license_type}</bdi>
                  {' · '}<time dateTime={student.registration_date}>{format(parseISO(student.registration_date), 'd MMM', { locale: arabic ? arTN : fr })}</time>
                </p>
              </div>
              <span className="dashboard-inline-meta">{statuses[student.status] || student.status}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
