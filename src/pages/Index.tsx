import { CalendarDays, CalendarRange, CarFront, ChevronRight, GraduationCap, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { StatCard } from '@/components/StatCard';
import { UpcomingLessons } from '@/components/UpcomingLessons';
import { RecentStudents } from '@/components/RecentStudents';
import { QuickActions } from '@/components/QuickActions';
import { VehicleAlerts } from '@/components/VehicleAlerts';
import { supabase } from '@/integrations/supabase/client';
import { useLanguage } from '@/contexts/LanguageContext';
import { passRateFromCounts, schoolDate, formatTnd } from '@/lib/school';
import './dashboard-home.css';

export default function Index() {
  const { t, language } = useLanguage();
  const arabic = language === 'tn';
  const locale = arabic ? 'ar-TN' : 'fr-TN';
  const count = new Intl.NumberFormat(locale, { numberingSystem: 'latn' });
  const date = new Date();
  const today = schoolDate(date);
  const todayLabel = new Intl.DateTimeFormat(locale, {
    dateStyle: 'full', timeZone: 'Africa/Tunis', numberingSystem: 'latn',
  }).format(date);

  const { data: stats, isLoading, isError, refetch } = useQuery({
    queryKey: ['dashboard-stats', today],
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc('dashboard_summary').abortSignal(signal).single();
      if (error) throw error;
      return data;
    },
  });

  const lessonsChange = stats && stats.lessons_last_month > 0
    ? Math.round((stats.lessons_this_month - stats.lessons_last_month) * 100 / stats.lessons_last_month)
    : null;
  const passRate = stats ? passRateFromCounts(stats.exam_passes, stats.exam_failures) : null;

  return (
    <div className="dashboard-home">
      <header className="dashboard-page-header">
        <div>
          <time dateTime={today}><CalendarDays size={16} aria-hidden="true" />{todayLabel}</time>
          <h1>{arabic ? 'لوحة المتابعة' : 'Tableau de bord'}</h1>
        </div>
        <Link className="dashboard-header-action" to="/schedule">
          {arabic ? 'شوف البرنامج' : 'Voir le planning'}
          <ChevronRight className="dashboard-directional-icon" size={16} aria-hidden="true" />
        </Link>
      </header>

      {isError && (
        <p className="dashboard-notice" role="alert">
          {arabic ? 'الإحصائيات موش متوفرة.' : 'Statistiques indisponibles.'}{' '}
          <button type="button" className="dashboard-text-link" onClick={() => void refetch()}>
            {arabic ? 'عاود جرّب' : 'Réessayer'}
          </button>
        </p>
      )}
      {isLoading && (
        <div className="dashboard-loading" role="status">
          {t.common.loading}
        </div>
      )}

      {stats && (
        <div className="dashboard-metrics">
          <dl className="dashboard-metric-grid" aria-label={arabic ? 'أرقام المدرسة' : 'Activité de l’auto-école'}>
            <StatCard
              icon={GraduationCap}
              title={t.dashboard.activeStudents}
              value={count.format(stats.active_students)}
              detail={stats.new_students > 0 ? <><bdi dir="ltr">+{count.format(stats.new_students)}</bdi> {t.dashboard.thisMonth}</> : undefined}
            />
            <StatCard
              icon={UsersRound}
              title={t.dashboard.instructorsCount}
              value={`${count.format(stats.active_instructors)}/${count.format(stats.total_instructors)}`}
              detail={arabic ? 'المعلّمين الناشطين' : 'Moniteurs actifs'}
            />
            <StatCard
              icon={CarFront}
              title={t.dashboard.vehiclesCount}
              value={count.format(stats.total_vehicles)}
              detail={stats.maintenance_vehicles > 0
                ? <><bdi dir="ltr">{count.format(stats.maintenance_vehicles)}</bdi> {t.dashboard.inMaintenance}</>
                : <><bdi dir="ltr">{count.format(stats.available_vehicles)}</bdi> {arabic ? 'متوفّرة' : 'disponibles'}</>}
            />
            <StatCard
              icon={CalendarRange}
              title={t.dashboard.lessonsThisMonth}
              value={count.format(stats.lessons_this_month)}
              detail={lessonsChange !== null
                ? <><bdi dir="ltr">{lessonsChange > 0 ? '+' : ''}{count.format(lessonsChange)}%</bdi> {t.dashboard.vsLastMonth}</>
                : undefined}
            />
          </dl>
        </div>
      )}

      <div className="dashboard-sections">
        <div className="dashboard-secondary">
          <UpcomingLessons />
          {stats && (
            <section className="dashboard-panel" aria-labelledby="dashboard-monthly-title">
              <header className="dashboard-panel-header">
                <h2 id="dashboard-monthly-title">{arabic ? 'ملخّص الشهر' : 'Résumé du mois'}</h2>
              </header>
              <dl className="dashboard-monthly-grid">
                <StatCard title={arabic ? 'مداخيل هالشهر' : 'Revenus ce mois'} value={formatTnd(stats.revenue ?? 0, language)} />
                <StatCard title={arabic ? 'نسبة النجاح هالشهر' : 'Taux de réussite ce mois'} value={passRate === null ? '—' : `${count.format(passRate)}%`} />
                <StatCard title={arabic ? 'نجاحات هالشهر' : 'Examens réussis'} value={count.format(stats.exam_passes)} />
              </dl>
            </section>
          )}
        </div>
        <div className="dashboard-secondary">
          <QuickActions />
          <VehicleAlerts />
          <RecentStudents />
        </div>
      </div>
    </div>
  );
}
