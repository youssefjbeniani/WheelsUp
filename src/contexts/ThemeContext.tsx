import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { brandingPalette, colorTokens, normalizeBrandColor } from '@/lib/branding-colors';
import { useAuth } from './AuthContext';

interface ThemeSettings {
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
  schoolName: string;
}

interface ThemeContextType {
  theme: ThemeSettings;
  isDark: boolean;
  toggleDarkMode: () => void;
  updateTheme: (settings: Partial<ThemeSettings>, schoolSettingsId: string) => Promise<void>;
  loading: boolean;
}

const defaultTheme: ThemeSettings = {
  primaryColor: '#7c3aed',
  secondaryColor: '#4f46e5',
  logoUrl: null,
  schoolName: 'Auto École',
};

const storageKey = 'drive-academy-theme';
const themeColumns = 'primary_color, secondary_color, dark_mode_enabled, logo_url, school_name';
const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function readThemePreference() {
  try {
    const value = localStorage.getItem(storageKey);
    return value === 'dark' ? true : value === 'light' ? false : null;
  } catch {
    return null;
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id;
  const queryClient = useQueryClient();
  const themeKey = ['school-theme', userId] as const;
  const { data: savedTheme, isLoading: loading } = useQuery({
    queryKey: themeKey,
    enabled: Boolean(userId),
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('school_settings')
        .select(themeColumns).order('id').limit(1).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const hasBranding = Boolean(savedTheme);
  const theme: ThemeSettings = savedTheme ? {
    primaryColor: normalizeBrandColor(savedTheme.primary_color ?? '') ?? defaultTheme.primaryColor,
    secondaryColor: normalizeBrandColor(savedTheme.secondary_color ?? '') ?? defaultTheme.secondaryColor,
    logoUrl: savedTheme.logo_url,
    schoolName: savedTheme.school_name || defaultTheme.schoolName,
  } : defaultTheme;
  const [preference, setPreference] = useState(readThemePreference);
  const isDark = preference ?? savedTheme?.dark_mode_enabled ?? false;

  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
  }, [isDark]);

  useLayoutEffect(() => {
    const style = document.documentElement.style;
    const primary = colorTokens(theme.primaryColor);
    const secondary = colorTokens(theme.secondaryColor);
    const variables = {
      '--primary': primary.background,
      '--primary-foreground': primary.foreground,
      '--sidebar-primary': primary.background,
      '--sidebar-primary-foreground': primary.foreground,
      '--secondary': secondary.background,
      '--secondary-foreground': secondary.foreground,
      ...(hasBranding ? brandingPalette(theme.primaryColor, theme.secondaryColor, isDark) : {}),
    };
    for (const [property, value] of Object.entries(variables)) style.setProperty(property, value);
    return () => { for (const property of Object.keys(variables)) style.removeProperty(property); };
  }, [theme.primaryColor, theme.secondaryColor, hasBranding, isDark]);

  const toggleDarkMode = () => {
    const next = !isDark;
    setPreference(next);
    try {
      localStorage.setItem(storageKey, next ? 'dark' : 'light');
    } catch {
      // The current theme still works when browser storage is unavailable.
    }
  };

  const updateTheme: ThemeContextType['updateTheme'] = async (settings, schoolSettingsId) => {
    const primary = settings.primaryColor === undefined ? undefined : normalizeBrandColor(settings.primaryColor);
    const secondary = settings.secondaryColor === undefined ? undefined : normalizeBrandColor(settings.secondaryColor);
    if ((settings.primaryColor !== undefined && !primary) || (settings.secondaryColor !== undefined && !secondary)) {
      throw new Error('Sélectionnez une couleur valide.');
    }

    const { data, error } = await supabase.from('school_settings').update({
      primary_color: primary,
      secondary_color: secondary,
      logo_url: settings.logoUrl,
      school_name: settings.schoolName,
    }).eq('id', schoolSettingsId).select(themeColumns).single();
    if (error) throw error;
    await queryClient.cancelQueries({ queryKey: themeKey, exact: true });
    queryClient.setQueryData(themeKey, data);
  };

  return (
    <ThemeContext.Provider value={{ theme, isDark, toggleDarkMode, updateTheme, loading }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used within a ThemeProvider');
  return context;
}
