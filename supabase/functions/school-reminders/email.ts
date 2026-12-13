export interface Reminder {
  delivery_id: string;
  attempt: number;
  kind: 'lesson' | 'exam';
  recipient: string;
  event_at: string;
  has_time: boolean;
  school_name: string;
  location: string | null;
}

type DeliveryResult =
  | { sent: true }
  | { sent: false; retry: boolean; code: 'invalid_email' | 'provider_rejected' | 'provider_unavailable' };

const dateFormat = new Intl.DateTimeFormat('fr-TN', { dateStyle: 'full', timeZone: 'Africa/Tunis' });
const timeFormat = new Intl.DateTimeFormat('fr-TN', {
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Africa/Tunis',
});

export async function sendReminder(
  reminder: Reminder,
  { apiKey, from }: { apiKey: string; from: string },
  request = fetch,
): Promise<DeliveryResult> {
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(reminder.recipient)) {
    return { sent: false, retry: false, code: 'invalid_email' };
  }

  const event = reminder.kind === 'exam' ? 'examen' : 'leçon de conduite';
  const date = new Date(reminder.event_at);
  const dateText = dateFormat.format(date);
  const timeText = reminder.has_time ? ' à ' + timeFormat.format(date) + ' (heure de Tunis)' : '';
  const lines = [
    'Bonjour,',
    '',
    'Votre ' + event + ' est prévu' + (reminder.kind === 'lesson' ? 'e' : '') + ' le ' + dateText + timeText + '.',
    ...(reminder.location ? ['Lieu : ' + reminder.location] : []),
    '',
    'Pour toute modification, contactez votre auto-école.',
    '',
    reminder.school_name,
  ];

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await request('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + apiKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'wheelsup-reminder/' + reminder.delivery_id,
      },
      body: JSON.stringify({
        from,
        to: [reminder.recipient],
        subject: 'Rappel · ' + event.charAt(0).toUpperCase() + event.slice(1) + ' du ' + dateText,
        text: lines.join('\n'),
      }),
      signal: controller.signal,
    });
    if (response.status === 409) {
      const body = await response.json().catch(() => null);
      if (body?.name === 'concurrent_idempotent_requests') {
        return { sent: false, retry: true, code: 'provider_unavailable' };
      }
      return { sent: false, retry: false, code: 'provider_rejected' };
    }
    await response.body?.cancel();
    if (response.ok) return { sent: true };
    const retry = response.status === 429 || response.status >= 500;
    return { sent: false, retry, code: retry ? 'provider_unavailable' : 'provider_rejected' };
  } catch {
    return { sent: false, retry: true, code: 'provider_unavailable' };
  } finally {
    clearTimeout(timeout);
  }
}
