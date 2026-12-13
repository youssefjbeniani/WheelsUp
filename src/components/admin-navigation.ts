import {
  BarChart3, CalendarDays, CarFront, ClipboardCheck, CreditCard, GraduationCap,
  LayoutDashboard, ReceiptText, Settings, UserRoundPlus, UsersRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

interface Section {
  path: string;
  fr: string;
  tn: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  mobile?: boolean;
}

interface NavigationGroup {
  fr: string;
  tn: string;
  sections: Section[];
}

const groups: NavigationGroup[] = [
  { fr: 'Suivi quotidien', tn: 'المتابعة اليومية', sections: [
    { path: '/', fr: 'Tableau de bord', tn: 'لوحة المتابعة', icon: LayoutDashboard, mobile: true },
    { path: '/schedule', fr: 'Planning', tn: 'البرنامج', icon: CalendarDays, mobile: true },
  ] },
  { fr: 'Auto-école', tn: 'مدرسة السياقة', sections: [
    { path: '/students', fr: 'Élèves', tn: 'التلامذة', icon: GraduationCap, mobile: true },
    { path: '/instructors', fr: 'Moniteurs', tn: 'المعلّمين', icon: UsersRound, mobile: true },
    { path: '/vehicles', fr: 'Véhicules', tn: 'الكراهب', icon: CarFront },
    { path: '/exams', fr: 'Examens', tn: 'الامتحانات', icon: ClipboardCheck },
    { path: '/leads', fr: 'Prospects', tn: 'المترشّحين', icon: UserRoundPlus },
  ] },
  { fr: 'Gestion', tn: 'التسيير', sections: [
    { path: '/payments', fr: 'Paiements', tn: 'الخلاص', icon: CreditCard },
    { path: '/expenses', fr: 'Dépenses', tn: 'المصاريف', icon: ReceiptText, adminOnly: true },
    { path: '/analytics', fr: 'Statistiques', tn: 'الإحصائيات', icon: BarChart3 },
    { path: '/settings', fr: 'Paramètres', tn: 'الإعدادات', icon: Settings },
  ] },
];

export function getAdminNavigation(isAdmin: boolean) {
  return groups.map(group => ({
    ...group,
    sections: group.sections.filter(section => !section.adminOnly || isAdmin),
  }));
}

export function isAdminSection(pathname: string, path: string) {
  return pathname === path || (path !== '/' && pathname.startsWith(path + '/'));
}
