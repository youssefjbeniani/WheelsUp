import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LessonForm } from '@/components/forms/LessonForm';
import { LanguageProvider } from '@/contexts/LanguageContext';
import type { Tables } from '@/integrations/supabase/types';

const { insertLesson, updateLesson, vehicle } = vi.hoisted(() => ({
  insertLesson: vi.fn().mockResolvedValue({ error: null }),
  updateLesson: vi.fn(),
  vehicle: {
    id: 'vehicle', brand: 'Peugeot', model: '206', license_plate: '123',
    insurance_expiry: '2026-11-30', technical_inspection_expiry: '2027-01-01', inspection_exempt: false,
  },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => {
      const rows = table === 'vehicles' ? [vehicle] : table === 'students'
        ? [{ id: 'student', first_name: 'Test', last_name: 'Student' }]
        : [{ id: 'instructor', first_name: 'Test', last_name: 'Instructor' }];
      const builder = {
        select: () => builder, eq: () => builder, in: () => builder, order: () => builder,
        range: () => builder, abortSignal: () => builder,
        single: async () => ({ data: rows[0], error: null }),
        then: (resolve: (value: unknown) => void) => Promise.resolve({ data: rows, error: null }).then(resolve),
        insert: insertLesson,
        update: (data: unknown) => { updateLesson(data); return builder; },
      };
      return builder;
    },
  },
}));

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const booking: Partial<Tables<'lessons'>> = {
  student_id: 'student', instructor_id: 'instructor', vehicle_id: 'vehicle',
  scheduled_date: '2026-12-01', start_time: '09:00:00', end_time: '10:00:00',
  lesson_type: 'practical', status: 'scheduled',
};

function renderLesson(lesson: typeof booking) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <LanguageProvider>
        <LessonForm open lesson={lesson} onOpenChange={vi.fn()} onSuccess={vi.fn()} />
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

it('flags expired insurance before saving and opens the vehicle documents without dropping the lesson draft', async () => {
  renderLesson(booking);
  const warning = await screen.findByText('Assurance expirée à la date de la leçon.');
  expect(warning).toBeVisible();
  fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Draft note' } });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' })));
  expect(insertLesson).not.toHaveBeenCalled();
  expect(screen.getByRole('combobox', { name: 'Véhicule' })).toHaveFocus();

  fireEvent.click(screen.getByRole('button', { name: 'Modifier les documents du véhicule' }));
  expect(await screen.findByRole('tab', { name: 'Documents', selected: true })).toBeVisible();
  expect(document.getElementById('insurance_expiry')).toHaveValue('2026-11-30');
  fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
  expect(screen.getByLabelText('Notes')).toHaveValue('Draft note');

  fireEvent.change(document.getElementById('scheduled_date')!, { target: { value: '2026-11-30' } });
  expect(warning).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(insertLesson).toHaveBeenCalledWith(expect.objectContaining({ scheduled_date: '2026-11-30' })));
});

it('allows notes-only edits on existing bookings that predate the document check', async () => {
  renderLesson({ ...booking, id: 'existing-lesson' });
  await waitFor(() => expect(screen.getByRole('combobox', { name: 'Véhicule' })).toHaveTextContent('Peugeot 206'));
  fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Updated note' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
  await waitFor(() => expect(updateLesson).toHaveBeenCalledWith(expect.objectContaining({ notes: 'Updated note' })));
});
