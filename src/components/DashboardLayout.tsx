import { Suspense, useEffect, useRef, useState } from 'react';
import { PageLoading } from '@/components/PageLoading';
import { ChevronRight, Languages, Moon, Search, Sun } from 'lucide-react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { SidebarProvider } from '@/components/ui/sidebar';
import { AppSidebar } from '@/components/AppSidebar';
import { MobileQuickActions } from '@/components/MobileQuickActions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogClose, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useAuth } from '@/contexts/AuthContext';
import { getAdminNavigation, isAdminSection } from './admin-navigation';

import './admin-shell.css';

const normalize = (text: string) => text.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase();

export function DashboardLayout() {
  const { language, dir, setLanguage } = useLanguage();
  const { isDark, toggleDarkMode } = useTheme();
  const { isAdmin } = useAuth();
  const { pathname } = useLocation();
  const [query, setQuery] = useState('');
  const content = useRef<HTMLElement>(null);
  const previousPath = useRef(pathname);
  const arabic = language === 'tn';
  const navigation = getAdminNavigation(isAdmin).flatMap(group => group.sections);
  const section = navigation.find(item => isAdminSection(pathname, item.path));
  const isStudentRecord = section?.path === '/students' && pathname !== section.path;
  const searchLabel = arabic ? 'لوّج على قسم' : 'Rechercher une section';
  const matches = navigation.filter(item => normalize(item[language]).includes(normalize(query.trim())));

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    window.scrollTo({ top: 0, behavior: 'instant' });
    content.current?.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <SidebarProvider className="admin-shell" dir={dir}>
      <a className="admin-skip-link" href="#admin-content">{arabic ? 'امشي للمحتوى' : 'Aller au contenu'}</a>
      <AppSidebar />
      <div className="admin-workspace">
        <header className="admin-topbar">
          <nav className="admin-topbar-location" aria-label={arabic ? 'وين إنت' : 'Fil d’Ariane'}>
            <Link to="/" aria-current={section?.path === '/' ? 'page' : undefined}>WheelsUp</Link>
            {section?.path !== '/' && section && (
              <>
                <ChevronRight size={14} className="admin-directional-icon" aria-hidden="true" />
                {isStudentRecord ? <Link to={section.path}>{section[language]}</Link> : <span aria-current="page">{section[language]}</span>}
                {isStudentRecord && (
                  <>
                    <ChevronRight size={14} className="admin-directional-icon" aria-hidden="true" />
                    <span aria-current="page">{arabic ? 'الملفّ' : 'Fiche'}</span>
                  </>
                )}
              </>
            )}
          </nav>
          <div className="admin-topbar-tools">
            <Dialog onOpenChange={open => { if (!open) setQuery(''); }}>
              <DialogTrigger asChild>
                <Button variant="outline" className="admin-search-trigger" aria-label={searchLabel}>
                  <Search aria-hidden="true" />
                  <span>{arabic ? 'لوّج' : 'Rechercher'}</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="admin-search-dialog" aria-describedby={undefined}>
                <DialogHeader><DialogTitle>{searchLabel}</DialogTitle></DialogHeader>
                <Input type="search" value={query} onChange={event => setQuery(event.target.value)} aria-label={searchLabel}
                  placeholder={arabic ? 'مثال: البرنامج' : 'Ex. Planning'} />
                {matches.length ? (
                  <ul className="admin-search-results">
                    {matches.map(item => (
                      <li key={item.path}>
                        <DialogClose asChild>
                          <Link to={item.path}>
                            <item.icon size={18} aria-hidden="true" />
                            <span>{item[language]}</span>
                            <ChevronRight className="admin-directional-icon" size={16} aria-hidden="true" />
                          </Link>
                        </DialogClose>
                      </li>
                    ))}
                  </ul>
                ) : <p role="status" className="text-sm text-muted-foreground">{arabic ? 'ما فماش قسم مطابق' : 'Aucune section trouvée'}</p>}
              </DialogContent>
            </Dialog>
            <Button variant="ghost" size="icon" className="admin-topbar-icon"
              aria-label={arabic ? 'بدّل للفرنسية' : 'Passer au tunisien'} onClick={() => setLanguage(arabic ? 'fr' : 'tn')}>
              <Languages aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon" className="admin-topbar-icon" onClick={toggleDarkMode}
              aria-pressed={isDark} aria-label={arabic ? 'المظهر الغامق' : 'Mode sombre'}>
              {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            </Button>
          </div>
        </header>
        <main ref={content} id="admin-content" className="admin-content" tabIndex={-1}>
          <Suspense fallback={<PageLoading withinDashboard />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <MobileQuickActions />
    </SidebarProvider>
  );
}
