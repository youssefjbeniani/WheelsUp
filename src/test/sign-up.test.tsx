import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import Auth from '@/pages/Auth';
import AuthCallback from '@/pages/AuthCallback';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { LanguageProvider } from '@/contexts/LanguageContext';

const { signUp, signIn, signOut, auth, useIsMobile } = vi.hoisted(() => ({
  signUp: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(),
  useIsMobile: vi.fn(() => true),
  auth: { user: null as { id: string; email?: string } | null, loading: false, isStaff: false, isAdmin: false },
}));

vi.mock('@/hooks/use-mobile', () => ({ useIsMobile }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { signUp } } }));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ ...auth, signIn, signOut }),
}));

afterEach(() => {
  cleanup();
  signUp.mockReset();
  signIn.mockReset();
  signOut.mockReset();
  localStorage.removeItem('app-language');
  useIsMobile.mockReturnValue(true);
  auth.user = null;
});

const samplePassword = 'Sample-password-123';

function submitSignUp() {
  render(
    <MemoryRouter>
      <LanguageProvider><Auth /></LanguageProvider>
    </MemoryRouter>,
  );
  expect(screen.queryByRole('button', { name: 'Créer un compte' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Continuer par email' }));
  const loginDialog = within(screen.getByRole('dialog', { name: 'Connexion par email' }));
  fireEvent.click(loginDialog.getByRole('button', { name: 'Créer un compte' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Créer un compte' }));
  fireEvent.change(dialog.getByLabelText('Nom complet'), { target: { value: ' Test Staff ' } });
  fireEvent.change(dialog.getByLabelText('Email'), { target: { value: 'staff@example.test' } });
  fireEvent.change(dialog.getByLabelText('Mot de passe'), { target: { value: samplePassword } });
  fireEvent.click(dialog.getByRole('button', { name: 'Créer un compte' }));
}

it.each([
  [new AuthRetryableFetchError('private network details', 0), 'service de connexion est inaccessible', 'خدمة الدخول'],
  [{ code: 'invalid_credentials' }, 'Vérifiez votre email et votre mot de passe', 'تثبّت من الإيميل'],
  [{ code: 'email_not_confirmed' }, 'lien de confirmation', 'رابط التأكيد'],
  [new Error('private network details'), 'La connexion a échoué', 'الدخول ما تمّش'],
] as const)('shows safe sign-in guidance in both languages for %s', async (error, french, tunisian) => {
  signIn.mockResolvedValue({ error });
  useIsMobile.mockReturnValue(false);
  render(
    <MemoryRouter>
      <LanguageProvider><Auth /></LanguageProvider>
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'staff@example.test' } });
  fireEvent.change(screen.getByLabelText('Mot de passe'), { target: { value: 'test-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Se connecter' }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent(french);
  expect(alert).not.toHaveTextContent('private network details');
  fireEvent.click(screen.getByRole('button', { name: 'Passer au tunisien' }));
  expect(alert).toHaveTextContent(tunisian);
});

it('creates an unprivileged signup and guides the user to email confirmation', async () => {
  signUp.mockResolvedValue({ error: null });
  submitSignUp();

  expect(signUp).toHaveBeenCalledWith({
    email: 'staff@example.test',
    password: samplePassword,
    options: {
      data: { full_name: 'Test Staff' },
      emailRedirectTo: new URL('/auth/callback', window.location.origin).href,
    },
  });
  expect(await screen.findByRole('status')).toHaveTextContent('lien de confirmation');
});

it('reports disabled registrations and keeps the form available', async () => {
  signUp.mockResolvedValue({ error: { code: 'signup_disabled' } });
  submitSignUp();

  expect(await screen.findByRole('alert')).toHaveTextContent('Les inscriptions sont fermées');
  expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Créer un compte' })).toBeEnabled();
});

it('keeps email sign-in and registration inline on desktop', () => {
  useIsMobile.mockReturnValue(false);
  render(
    <MemoryRouter>
      <LanguageProvider><Auth /></LanguageProvider>
    </MemoryRouter>,
  );
  expect(screen.getByLabelText('Email')).toHaveAttribute('autocomplete', 'username');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Créer un compte' }));
  expect(screen.getByLabelText('Nom complet')).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Retour à la connexion' }));
  expect(screen.getByLabelText('Email')).toHaveFocus();
});

it('routes a signed-in account without a staff role to the activation screen', async () => {
  auth.user = { id: 'pending-user' };
  render(
    <MemoryRouter initialEntries={['/students']}>
      <LanguageProvider>
        <Routes>
          <Route path="/students" element={<ProtectedRoute><p>Staff records</p></ProtectedRoute>} />
          <Route path="/auth/callback" element={<p>Account activation</p>} />
        </Routes>
      </LanguageProvider>
    </MemoryRouter>,
  );

  expect(await screen.findByText('Account activation')).toBeVisible();
  expect(screen.queryByText('Staff records')).not.toBeInTheDocument();
});

it('switches the sign-in screen to Tunisian Arabic and sets RTL', () => {
  useIsMobile.mockReturnValue(false);
  render(<MemoryRouter><LanguageProvider><Auth /></LanguageProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Passer au tunisien' }));
  expect(screen.getByRole('heading', { name: 'ادخل' })).toBeVisible();
  expect(screen.getByLabelText('كلمة السر')).toBeVisible();
  expect(document.documentElement).toHaveAttribute('lang', 'ar-TN');
  expect(document.documentElement).toHaveAttribute('dir', 'rtl');
  expect(localStorage.getItem('app-language')).toBe('tn');
  fireEvent.click(screen.getByRole('button', { name: 'بدّل للفرنسية' }));
  expect(screen.getByRole('heading', { name: 'Se connecter' })).toBeVisible();
});

it('shows the pending account and keeps the return path when switching accounts', async () => {
  auth.user = { id: 'pending-user', email: 'pending@example.test' };
  signOut.mockResolvedValue(true);
  function SignInDestination() {
    const { state } = useLocation();
    return <p>Return to {state?.returnTo}</p>;
  }
  render(
    <MemoryRouter initialEntries={[{ pathname: '/auth/callback', state: { returnTo: '/students' } }]}>
      <LanguageProvider>
        <Routes>
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/auth" element={<SignInDestination />} />
        </Routes>
      </LanguageProvider>
    </MemoryRouter>,
  );

  expect(screen.getByRole('heading', { name: 'Compte en attente d’activation' })).toBeVisible();
  expect(screen.getByText('pending@example.test')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Retour au site' })).toHaveAttribute('href', '/welcome');
  fireEvent.click(screen.getByRole('button', { name: 'Utiliser un autre compte' }));
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(await screen.findByText('Return to /students')).toBeVisible();
});
