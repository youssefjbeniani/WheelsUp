import { ChevronLeft, ChevronsUpDown, LogOut, Menu } from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getAdminNavigation, isAdminSection } from './admin-navigation';

export function AppSidebar() {
  const { state, setOpen, isMobile } = useSidebar();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, profile, signOut, isAdmin } = useAuth();
  const { language, dir } = useLanguage();
  const { theme } = useTheme();
  const arabic = language === 'tn';
  const collapsed = state === 'collapsed';
  const userName = profile?.full_name || user?.email || '';
  const initials = userName.trim().split(/\s+/).map(name => name[0]).join('').slice(0, 2).toUpperCase();

  async function handleSignOut() {
    if (await signOut()) navigate('/auth', { replace: true });
  }

  if (isMobile) return null;

  return (
    <Sidebar side={dir === 'rtl' ? 'right' : 'left'} collapsible="icon">
      <SidebarHeader className="admin-rail-header">
        {!collapsed && (
          <Link to="/" className="admin-wordmark">
            <span className="admin-brand-icon">
              {theme.logoUrl && /^https:\/\//.test(theme.logoUrl)
                ? <img src={theme.logoUrl} width="32" height="32" alt="" />
                : <span className="admin-sidebar-mark" aria-hidden="true" />}
            </span>
            <span dir="ltr">WheelsUp</span>
          </Link>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="admin-rail-toggle"
          onClick={() => setOpen(collapsed)}
          aria-expanded={!collapsed}
          aria-label={arabic ? 'القائمة الجانبية' : 'Menu latéral'}
        >
          {collapsed ? <Menu aria-hidden="true" /> : <ChevronLeft className="admin-directional-icon" aria-hidden="true" />}
        </Button>
      </SidebarHeader>

      <SidebarContent>
        <nav aria-label={arabic ? 'أقسام التطبيق' : 'Navigation principale'}>
          {getAdminNavigation(isAdmin).map(group => (
            <SidebarGroup key={group.fr} className="admin-rail-group">
              {!collapsed && <SidebarGroupLabel>{group[language]}</SidebarGroupLabel>}
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.sections.map(section => (
                    <SidebarMenuItem key={section.path}>
                      <SidebarMenuButton asChild isActive={isAdminSection(pathname, section.path)} tooltip={collapsed ? section[language] : undefined}>
                        <NavLink to={section.path} end={section.path === '/'} aria-label={section[language]}>
                          <section.icon aria-hidden="true" />
                          {!collapsed && <span>{section[language]}</span>}
                        </NavLink>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>

      {!collapsed && (
        <SidebarFooter className="admin-rail-footer">
          <Link to="/settings" className="admin-account" aria-label={arabic ? 'إعدادات الحساب' : 'Paramètres du compte'}>
            <Avatar className="h-8 w-8 shrink-0"><AvatarFallback>{initials || 'W'}</AvatarFallback></Avatar>
            <span>
              <strong><bdi>{userName}</bdi></strong>
              <small>{isAdmin ? (arabic ? 'مدير' : 'Administration') : (arabic ? 'معلم' : 'Moniteur')}</small>
            </span>
            <ChevronsUpDown size={14} aria-hidden="true" />
          </Link>
          <Button variant="ghost" size="icon" aria-label={arabic ? 'خروج' : 'Se déconnecter'} onClick={() => void handleSignOut()}>
            <LogOut aria-hidden="true" />
          </Button>
        </SidebarFooter>
      )}
    </Sidebar>
  );
}
