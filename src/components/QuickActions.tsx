import { Car, ChevronRight, ClipboardCheck, GraduationCap, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';

const actions = [
  { fr: 'Élèves', tn: 'التلامذة', icon: GraduationCap, to: '/students' },
  { fr: 'Examens', tn: 'الامتحانات', icon: ClipboardCheck, to: '/exams' },
  { fr: 'Véhicules', tn: 'الكراهب', icon: Car, to: '/vehicles' },
  { fr: 'Moniteurs', tn: 'المعلّمين', icon: UsersRound, to: '/instructors' },
];

export function QuickActions() {
  const { language } = useLanguage();
  return (
    <section className="dashboard-panel" aria-labelledby="dashboard-actions-title">
      <header className="dashboard-panel-header">
        <h2 id="dashboard-actions-title">{language === 'tn' ? 'اختصارات' : 'Raccourcis'}</h2>
      </header>
      <ul className="dashboard-action-list">
        {actions.map(({ to, icon: Icon, ...label }) => (
          <li key={to}>
            <Link to={to}>
              <Icon aria-hidden="true" size={16} strokeWidth={1.5} />
              <span>{label[language]}</span>
              <ChevronRight className="dashboard-directional-icon" aria-hidden="true" size={14} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
