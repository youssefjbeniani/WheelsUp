import { Link } from 'react-router-dom';
import { CalendarDays, ChevronRight } from 'lucide-react';
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format, parseISO, addDays } from "date-fns";
import { fr, arTN } from "date-fns/locale";

import { schoolDate, schoolTime } from "@/lib/school";
import { useLanguage } from "@/contexts/LanguageContext";
import { lessonTypeLabel } from '@/lib/training-types';

interface Lesson {
  id: string;
  scheduled_date: string;
  start_time: string;
  end_time: string;
  lesson_type: string;
  status: string;
  student: { first_name: string; last_name: string } | null;
  instructor: { first_name: string; last_name: string } | null;
  vehicle: { brand: string; model: string } | null;
}

export function UpcomingLessons() {
  const { language, t } = useLanguage();
  const { data: lessons = [], isLoading, isError } = useQuery({
    queryKey: ['upcoming-lessons'],
    queryFn: async () => {
      const today = schoolDate();
      const { data, error } = await supabase
        .from('lessons')
        .select(`
          id,
          scheduled_date,
          start_time,
          end_time,
          lesson_type,
          status,
          student:students(first_name, last_name),
          instructor:instructors(first_name, last_name),
          vehicle:vehicles(brand, model)
        `)
        .eq('status', 'scheduled')
        .or('scheduled_date.gt.' + today + ',and(scheduled_date.eq.' + today + ',start_time.gte.' + schoolTime() + ')')
        .order('scheduled_date', { ascending: true })
        .order('start_time', { ascending: true })
        .limit(6);

      if (error) throw error;
      return data as Lesson[];
    },
  });

  const getDateLabel = (dateStr: string) => {
    const date = parseISO(dateStr);
    if (dateStr === schoolDate()) return language === 'tn' ? 'اليوم' : "Aujourd'hui";
    if (dateStr === format(addDays(parseISO(schoolDate()), 1), 'yyyy-MM-dd')) return language === 'tn' ? 'غدوة' : 'Demain';
    return format(date, 'd MMM', { locale: language === 'tn' ? arTN : fr });
  };

  const arabic = language === 'tn';

  return (
    <section className="dashboard-panel dashboard-agenda" aria-labelledby="upcoming-lessons-title">
      <header className="dashboard-panel-header">
        <h2 id="upcoming-lessons-title">{arabic ? 'الحصص الجاية' : 'Prochaines leçons'}</h2>
        <Link to="/schedule" className="dashboard-text-link dashboard-agenda-link">
          {arabic ? 'البرنامج' : 'Voir le planning'}
          <ChevronRight className="dashboard-directional-icon" aria-hidden="true" size={16} strokeWidth={1.5} />
        </Link>
      </header>

      {isError ? (
        <p className="dashboard-notice" role="alert">{arabic ? 'البرنامج موش متوفّر.' : 'Planning indisponible.'}</p>
      ) : isLoading ? (
        <p className="dashboard-notice" role="status">{t.common.loading}</p>
      ) : lessons.length === 0 ? (
        <div className="dashboard-agenda-empty">
          <CalendarDays aria-hidden="true" size={20} strokeWidth={1.5} />
          <p>{arabic ? 'ما فمّاش حصص مبرمجة' : 'Aucune leçon à venir'}</p>
        </div>
      ) : (
        <ol className="dashboard-agenda-list">
          {lessons.map(lesson => (
            <li key={lesson.id} className="dashboard-lesson">
              <div className="dashboard-lesson-time">
                <span>{getDateLabel(lesson.scheduled_date)}</span>
                <time dateTime={`${lesson.scheduled_date}T${lesson.start_time}`} dir="ltr">{lesson.start_time.slice(0, 5)}</time>
                <span dir="ltr">{lesson.end_time.slice(0, 5)}</span>
              </div>
              <div className="dashboard-lesson-info">
                <div className="dashboard-lesson-title">
                  <strong>
                    {lesson.student
                      ? <bdi>{lesson.student.first_name} {lesson.student.last_name}</bdi>
                      : (arabic ? 'تلميذ موش معيّن' : 'Élève non assigné')}
                  </strong>
                  <span className="dashboard-inline-meta">{lessonTypeLabel(lesson.lesson_type, t.schedule)}</span>
                </div>
                <div className="dashboard-lesson-meta">
                  {lesson.instructor && <bdi>{lesson.instructor.first_name} {lesson.instructor.last_name}</bdi>}
                  {lesson.vehicle && <bdi>{lesson.vehicle.brand} {lesson.vehicle.model}</bdi>}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
