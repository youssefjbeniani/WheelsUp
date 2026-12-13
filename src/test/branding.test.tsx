import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/contexts/LanguageContext';
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext';
import { brandingPalette } from '@/lib/branding-colors';
import Settings from '@/pages/Settings';

const { database, update } = vi.hoisted(() => ({
  database: {
    id: 'school',
    primary_color: '#1f5d49',
    secondary_color: '#5939a0',
    dark_mode_enabled: false,
    // An old logo URL should not prevent saving a new palette.
    logo_url: 'legacy-logo.png',
    school_name: 'WheelsUp',
    license_types: ['B'],
    lesson_duration_minutes: 60,
    max_lessons_per_day: 8,
  },
  update: vi.fn(),
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'staff', email: 'staff@example.test' }, isAdmin: true, profile: null, roles: [] }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => {
      const read = {
        order: () => read,
        limit: () => read,
        abortSignal: () => read,
        maybeSingle: async () => ({ data: { ...database }, error: null }),
        single: async () => ({ data: { ...database }, error: null }),
      };
      return {
        select: () => read,
        update: (changes: Record<string, string | undefined>) => ({
          eq: (_column: string, id: string) => ({
            select: () => ({
              single: async () => {
                update(changes, id);
                Object.assign(database, Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)));
                return { data: { ...database }, error: null };
              },
            }),
          }),
        }),
      };
    },
  },
}));

afterEach(() => {
  cleanup();
  localStorage.removeItem('app-language');
  localStorage.removeItem('drive-academy-theme');
  document.documentElement.classList.remove('dark');
  update.mockClear();
  database.primary_color = '#1f5d49';
  database.secondary_color = '#5939a0';
});

function ThemeToggle() {
  const { toggleDarkMode } = useTheme();
  return <button onClick={toggleDarkMode}>Toggle theme</button>;
}

function renderBranding() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <ThemeProvider>
          <MemoryRouter initialEntries={['/settings?tab=branding']}>
            <ThemeToggle />
            <Settings />
          </MemoryRouter>
        </ThemeProvider>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

it('previews both draft colors, saves them to the settings row and reapplies them in each mode', async () => {
  const view = renderBranding();
  const primary = screen.getByRole('textbox', { name: 'Couleur principale' });
  const secondaryPicker = screen.getByLabelText('Choisir la couleur secondaire');
  const save = screen.getByRole('button', { name: 'Enregistrer le branding' });
  const preview = screen.getByRole('group', { name: 'Aperçu des couleurs' });
  const root = document.documentElement.style;

  await waitFor(() => expect(primary).toHaveValue('#1f5d49'));
  const original = root.getPropertyValue('--brand-primary');
  expect(original).toBe(brandingPalette('#1f5d49', '#5939a0', false)['--brand-primary']);
  fireEvent.change(primary, { target: { value: '#oops' } });
  expect(primary).toHaveAttribute('aria-invalid', 'true');
  expect(save).toBeDisabled();
  expect(root.getPropertyValue('--brand-primary')).toBe(original);

  fireEvent.change(primary, { target: { value: '085' } });
  fireEvent.blur(primary);
  expect(primary).toHaveValue('#008855');
  fireEvent.change(secondaryPicker, { target: { value: '#ac3717' } });
  const light = brandingPalette('#008855', '#ac3717', false);
  expect(preview.style.getPropertyValue('--primary')).toBe(light['--brand-primary']);
  expect(preview.style.getPropertyValue('--secondary')).toBe(light['--brand-secondary']);
  expect(update).not.toHaveBeenCalled();

  fireEvent.click(save);
  await waitFor(() => expect(root.getPropertyValue('--brand-primary')).toBe(light['--brand-primary']));
  expect(root.getPropertyValue('--brand-secondary')).toBe(light['--brand-secondary']);
  expect(update).toHaveBeenCalledWith(
    expect.objectContaining({ primary_color: '#008855', secondary_color: '#ac3717', logo_url: undefined }),
    'school',
  );

  fireEvent.click(screen.getByRole('button', { name: 'Toggle theme' }));
  const dark = brandingPalette('#008855', '#ac3717', true);
  expect(root.getPropertyValue('--brand-primary')).toBe(dark['--brand-primary']);
  expect(root.getPropertyValue('--brand-secondary')).toBe(dark['--brand-secondary']);
  view.unmount();
  renderBranding();
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Couleur principale' })).toHaveValue('#008855'));
  expect(screen.getByRole('textbox', { name: 'Couleur secondaire' })).toHaveValue('#ac3717');
  expect(root.getPropertyValue('--brand-primary')).toBe(dark['--brand-primary']);
});
