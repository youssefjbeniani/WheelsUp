import { Menu } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';
import { useAuth } from '@/contexts/AuthContext';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { getAdminNavigation, isAdminSection } from './admin-navigation';

export function MobileQuickActions() {
  const { pathname } = useLocation();
  const { language, dir } = useLanguage();
  const { isAdmin } = useAuth();
  const arabic = language === 'tn';
  const groups = getAdminNavigation(isAdmin);
  const tabs = groups.flatMap(group => group.sections.filter(section => section.mobile));
  const moreSelected = !tabs.some(tab => isAdminSection(pathname, tab.path));

  return (
    <nav className="mobile-nav admin-mobile-nav" dir={dir} aria-label={arabic ? 'أقسام التطبيق' : 'Navigation mobile'}>
      <div className="admin-mobile-tabs">
        {tabs.map(tab => (
          <NavLink key={tab.path} to={tab.path} end={tab.path === '/'}>
            <tab.icon aria-hidden="true" />
            <span>{tab.path === '/' ? (arabic ? 'الرئيسية' : 'Accueil') : tab[language]}</span>
          </NavLink>
        ))}
        <Sheet>
          <SheetTrigger className="admin-mobile-more" data-selected={moreSelected}>
            <Menu aria-hidden="true" />
            <span>{arabic ? 'أكثر' : 'Plus'}</span>
          </SheetTrigger>
          <SheetContent side="bottom" className="admin-mobile-sheet" closeLabel={arabic ? "سكّر" : "Fermer"} dir={dir} aria-describedby={undefined}>
            <SheetTitle>{arabic ? 'أقسام WheelsUp' : 'Sections WheelsUp'}</SheetTitle>
            <nav aria-label={arabic ? 'كل الأقسام' : 'Toutes les sections'} className="admin-mobile-directory">
              {groups.map(group => (
                <section key={group.fr}>
                  <h3>{group[language]}</h3>
                  <ul>
                    {group.sections.map(section => (
                      <li key={section.path}>
                        <SheetClose asChild>
                          <NavLink to={section.path} end={section.path === '/'}>
                            <section.icon aria-hidden="true" />
                            <span>{section[language]}</span>
                          </NavLink>
                        </SheetClose>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </nav>
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}
