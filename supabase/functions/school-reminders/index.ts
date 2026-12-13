import { createClient } from 'npm:@supabase/supabase-js@2.93.3';
import { sendReminder, type Reminder } from './email.ts';

function matchesJobSecret(request: Request, secret: string | undefined) {
  const supplied = request.headers.get('x-wheelsup-reminder-key');
  if (!secret || secret.length < 32 || supplied?.length !== secret.length) return false;
  let difference = 0;
  for (let index = 0; index < secret.length; index++) {
    difference |= secret.charCodeAt(index) ^ supplied.charCodeAt(index);
  }
  return difference === 0;
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  if (!matchesJobSecret(request, Deno.env.get('REMINDER_JOB_SECRET'))) {
    return new Response(null, { status: 401 });
  }

  const apiKey = Deno.env.get('RESEND_API_KEY');
  const from = Deno.env.get('REMINDER_FROM_EMAIL');
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!apiKey || !from || !url || !serviceKey) {
    return Response.json({ status: 'sender_not_configured' });
  }

  const database = createClient(url, serviceKey, { auth: { persistSession: false } });
  const { data, error } = await database.rpc('claim_school_reminders');
  if (error) {
    console.error('Could not claim reminders', error.code);
    return Response.json({ status: 'database_error' }, { status: 500 });
  }

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  let databaseErrors = 0;
  for (const reminder of data as Reminder[]) {
    const eligibility = await database.rpc('reminder_is_current', {
      p_delivery_id: reminder.delivery_id,
      p_attempt: reminder.attempt,
      p_recipient: reminder.recipient,
    });
    if (eligibility.error) {
      databaseErrors++;
      console.error('Could not verify reminder eligibility', eligibility.error.code);
      continue;
    }
    const result = eligibility.data === true
      ? await sendReminder(reminder, { apiKey, from })
      : { sent: false as const, retry: false, code: 'no_longer_eligible' };
    const updatedAt = new Date();
    const outcome = database.from('reminder_deliveries').update({
      status: result.sent ? 'sent' : 'failed',
      updated_at: updatedAt.toISOString(),
      error_code: result.sent ? null : result.code,
      next_attempt_at: !result.sent && result.retry && reminder.attempt < 3
        ? new Date(updatedAt.getTime() + 10 * 60_000).toISOString()
        : null,
    }).eq('id', reminder.delivery_id).eq('attempts', reminder.attempt).eq('status', 'sending');
    // Leave an expired lease retryable if this worker never called the provider.
    const update = await (eligibility.data === true
      ? outcome
      : outcome.gt('next_attempt_at', updatedAt.toISOString())).select('id').maybeSingle();

    if (update.error) {
      databaseErrors++;
      console.error('Could not record reminder outcome', update.error.code);
    } else if (!update.data) {
      databaseErrors++;
      console.error('Reminder claim no longer current');
    } else if (result.sent) {
      sent++;
    } else if (result.code === 'no_longer_eligible') {
      skipped++;
    } else {
      failed++;
    }
    if (eligibility.data === true) await new Promise(resolve => setTimeout(resolve, 550));
  }
  return Response.json({ sent, failed, skipped, databaseErrors }, { status: databaseErrors ? 500 : 200 });
});
