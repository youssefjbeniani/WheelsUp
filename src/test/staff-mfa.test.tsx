import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '@/components/ProtectedRoute';
import { LanguageProvider } from '@/contexts/LanguageContext';

const fixture = vi.hoisted(() => ({
  staffMfaStatus: 'required',
  listFactors: vi.fn(),
  enroll: vi.fn(),
  challengeAndVerify: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { mfa: {
    listFactors: fixture.listFactors, enroll: fixture.enroll, challengeAndVerify: fixture.challengeAndVerify,
  } } },
}));

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'synthetic-staff' }, isAdmin: true, isStaff: true, staffMfaStatus: fixture.staffMfaStatus,
    loading: false, accessError: false, signOut: vi.fn(),
  }),
}));

function receipt() {
  return (
    <MemoryRouter>
      <LanguageProvider>
        <ProtectedRoute><p>Synthetic receipt</p></ProtectedRoute>
      </LanguageProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  fixture.staffMfaStatus = 'required';
  vi.resetAllMocks();
});

it('offers a retry during a slow access check and keeps the receipt hidden', () => {
  vi.useFakeTimers();
  try {
    fixture.staffMfaStatus = 'checking';
    const view = render(receipt());
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
    act(() => vi.advanceTimersByTime(15_000));
    expect(screen.getByRole('button', { name: 'Réessayer' })).toBeVisible();
    expect(screen.queryByText('Synthetic receipt')).toBeNull();
    fixture.staffMfaStatus = 'ready';
    view.rerender(receipt());
    expect(screen.queryByRole('button', { name: 'Réessayer' })).toBeNull();
    expect(screen.getByText('Synthetic receipt')).toBeVisible();
  } finally {
    vi.useRealTimers();
  }
});

it('keeps a direct receipt hidden through enrollment until the session reaches AAL2', async () => {
  fixture.listFactors.mockResolvedValue({ data: { totp: [] }, error: null });
  fixture.enroll.mockResolvedValue({
    data: { id: 'new-factor', totp: { qr_code: 'data:image/svg+xml,fixture', secret: 'synthetic' } }, error: null,
  });
  fixture.challengeAndVerify.mockResolvedValue({ error: null });
  const view = render(receipt());
  expect(screen.queryByText('Synthetic receipt')).toBeNull();
  fireEvent.click(await screen.findByRole('button', { name: 'Configurer l’authentification' }));
  expect(await screen.findByAltText('Code QR de configuration')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Code à 6 chiffres'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Vérifier' }));
  expect(fixture.challengeAndVerify).toHaveBeenCalledWith({ factorId: 'new-factor', code: '123456' });
  expect(screen.queryByText('Synthetic receipt')).toBeNull();
  fixture.staffMfaStatus = 'ready';
  view.rerender(receipt());
  expect(screen.getByText('Synthetic receipt')).toBeVisible();
});

it('prompts a previously enrolled staff member and stays locked when the code is rejected', async () => {
  fixture.listFactors.mockResolvedValue({ data: { totp: [{ id: 'verified-factor' }] }, error: null });
  fixture.challengeAndVerify.mockResolvedValue({ error: new Error('fixture rejection') });
  render(receipt());
  fireEvent.change(await screen.findByLabelText('Code à 6 chiffres'), { target: { value: '123456' } });
  fireEvent.click(screen.getByRole('button', { name: 'Vérifier' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Code incorrect ou expiré.');
  expect(screen.queryByText('Synthetic receipt')).toBeNull();
  expect(fixture.enroll).not.toHaveBeenCalled();
});
