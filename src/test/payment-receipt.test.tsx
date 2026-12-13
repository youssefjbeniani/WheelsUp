import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/contexts/LanguageContext';
import PaymentReceipt from '@/pages/PaymentReceipt';

const { readPayment } = vi.hoisted(() => ({ readPayment: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => {
        const filters: Record<string, string> = {};
        const query = {
          eq: (key: string, value: string) => { filters[key] = value; return query; },
          abortSignal: () => query,
          maybeSingle: () => readPayment(filters),
        };
        return query;
      },
    }),
    rpc: () => ({
      abortSignal: () => ({
        maybeSingle: async () => ({ data: { school_name: 'WheelsUp' }, error: null }),
      }),
    }),
  },
}));

const paymentId = 'e0db9bf0-7dc4-425a-bc95-1c3728f95aa9';

function renderReceipt() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LanguageProvider>
        <MemoryRouter initialEntries={['/payments/' + paymentId + '/receipt']}>
          <Routes><Route path="/payments/:paymentId/receipt" element={<PaymentReceipt />} /></Routes>
        </MemoryRouter>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

it('prints only a completed payment and uses its stable reference when a receipt number is missing', async () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
  readPayment.mockResolvedValueOnce({ data: {
    id: paymentId,
    student_first_name: 'Test',
    student_last_name: 'Student',
    payment_date: '2026-11-26',
    paid_on: '2026-11-28',
    amount: 25.125,
    payment_type: 'cash',
    receipt_number: null,
    description: 'Leçon pratique',
  }, error: null });

  const first = renderReceipt();
  fireEvent.click(await screen.findByRole('button', { name: 'Imprimer ou enregistrer en PDF' }));
  expect(print).toHaveBeenCalledOnce();
  expect(screen.getByText(paymentId)).toBeVisible();
  expect(screen.getByText(/25,125 TND/)).toBeVisible();
  expect(screen.getByText('28 novembre 2026')).toBeVisible();
  expect(readPayment).toHaveBeenCalledWith({ id: paymentId, status: 'completed' });
  first.unmount();
  print.mockRestore();

  readPayment.mockResolvedValueOnce({ data: null, error: null });
  renderReceipt();
  expect(await screen.findByText('Un reçu est disponible une fois le paiement terminé.')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Imprimer ou enregistrer en PDF' })).toBeNull();
});
