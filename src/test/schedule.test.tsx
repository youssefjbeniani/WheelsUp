import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '@/contexts/LanguageContext';
import Schedule from '@/pages/Schedule';

const lessonQuery = vi.hoisted(() => ({
  from: vi.fn(),
  select: vi.fn().mockReturnThis(),
  gte: vi.fn().mockReturnThis(),
  lte: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  range: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: lessonQuery.from },
}));
vi.mock('@/lib/school', () => ({ schoolDate: () => '2026-11-26' }));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ isStaff: true, isAdmin: true }) }));
vi.mock('@/components/forms/LessonForm', () => ({ LessonForm: () => null }));
vi.mock('@/components/DeleteConfirmDialog', () => ({ DeleteConfirmDialog: () => null }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Planning', () => {
  it('loads lessons through Saturday and queries the next six-day week', async () => {
    lessonQuery.from.mockReturnValue(lessonQuery);
    lessonQuery.range
      .mockResolvedValueOnce({
        data: [{
          id: 'lesson-on-saturday',
          scheduled_date: '2026-11-28',
          start_time: '09:30:00',
          end_time: '10:30:00',
          lesson_type: 'practical',
          status: 'scheduled',
          student: { first_name: 'Samira', last_name: 'Test' },
        }],
        error: null,
      })
      .mockResolvedValueOnce({ data: [], error: null });

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <LanguageProvider>
          <Schedule />
        </LanguageProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText('Samira Test')).toBeVisible();
    expect(screen.getByText('09:30–10:30')).toBeVisible();
    expect(lessonQuery.gte).toHaveBeenNthCalledWith(1, 'scheduled_date', '2026-11-23');
    expect(lessonQuery.lte).toHaveBeenNthCalledWith(1, 'scheduled_date', '2026-11-28');

    fireEvent.click(screen.getByRole('button', { name: 'Semaine suivante' }));
    await waitFor(() => expect(lessonQuery.lte).toHaveBeenNthCalledWith(2, 'scheduled_date', '2026-12-05'));
    expect(lessonQuery.gte).toHaveBeenNthCalledWith(2, 'scheduled_date', '2026-11-30');
    expect(screen.queryByText('Samira Test')).not.toBeInTheDocument();
    queryClient.clear();
  });
});
