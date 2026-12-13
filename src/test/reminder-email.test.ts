import { expect, it, vi } from 'vitest';
import { sendReminder, type Reminder } from '../../supabase/functions/school-reminders/email.ts';

const config = { apiKey: 'test-key', from: 'WheelsUp <reminders@example.test>' };
const exam: Reminder = {
  delivery_id: 'same-delivery-id',
  attempt: 1,
  kind: 'exam',
  recipient: 'student@example.test',
  event_at: '2026-11-28T08:00:00Z',
  has_time: false,
  school_name: 'WheelsUp',
  location: 'Tunis',
};

it('sends date-only exams without an invented time and uses the same delivery key on retry', async () => {
  const request = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 429 }))
    .mockResolvedValueOnce(new Response(null, { status: 200 }));

  await expect(sendReminder(exam, config, request)).resolves.toEqual({ sent: false, retry: true, code: 'provider_unavailable' });
  await expect(sendReminder({ ...exam, attempt: 2 }, config, request)).resolves.toEqual({ sent: true });
  const first = request.mock.calls[0][1]!;
  const second = request.mock.calls[1][1]!;
  expect((first.headers as Record<string, string>)['Idempotency-Key']).toBe('wheelsup-reminder/same-delivery-id');
  expect(second.headers).toEqual(first.headers);
  expect(second.body).toBe(first.body);
  expect(JSON.parse(String(first.body)).text).toContain('28 novembre 2026.');
  expect(JSON.parse(String(first.body)).text).not.toContain('09:00');
});

it('sends lesson times in Tunis time and treats bad addresses as permanent failures', async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
  await expect(sendReminder({ ...exam, recipient: 'bad-email' }, config, request)).resolves.toEqual({
    sent: false, retry: false, code: 'invalid_email',
  });
  expect(request).not.toHaveBeenCalled();
  await sendReminder({ ...exam, kind: 'lesson', has_time: true, location: null }, config, request);
  expect(JSON.parse(String(request.mock.calls[0][1]!.body)).text).toContain('09:00 (heure de Tunis)');
});
