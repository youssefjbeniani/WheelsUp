# WheelsUp email reminders

Lessons send 24 hours before the start time. Exams send 48 hours before the start time. For exams with a date only, the scheduler uses 09:00 in Tunis and the email shows only the date. The job uses a four-hour catch-up window and skips records with no email address.

## Activate delivery

Choose the intended Supabase project before setting a sender or creating a job. Keep the staging sender, API key, scheduled job, and test recipients separate from the active app.

1. Verify a sender domain in Resend and create a sending API key.
2. Apply the reminder delivery and security boundary migrations before deploying the matching `school-reminders` Edge Function. The function checks a separate job secret, so deploy with the `verify_jwt = false` setting in `config.toml`.
3. In the target project's Edge Function Secrets, add `RESEND_API_KEY`, `REMINDER_FROM_EMAIL` (the verified sender address) and `REMINDER_JOB_SECRET` (a randomly generated value of at least 32 characters).
4. In Supabase Vault, create `wheelsup_reminder_job_secret` with the same random value. Enable the Cron and pg_net extensions, then run the SQL below in the WheelsUp SQL Editor.
5. Open **Paramètres → Notifications** in WheelsUp, select the desired reminders and save. **Historique des rappels** shows attempts and whether the email provider accepted each message.

```sql
select cron.schedule(
  'wheelsup-lesson-exam-reminders',
  '*/10 * * * *',
  $job$
  select net.http_post(
    url := 'https://<target-project-ref>.supabase.co/functions/v1/school-reminders',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-wheelsup-reminder-key', secret.decrypted_secret
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 90000
  )
  from vault.decrypted_secrets secret
  where secret.name = 'wheelsup_reminder_job_secret';
  $job$
);
```

To pause all delivery, disable the job in Supabase Cron. To stop one type of reminder, turn off its setting in WheelsUp.

On staging, configure a verified sender and confirm that one lesson reaches a controlled test inbox before enabling the recurring HTTP job. The staging Cron rehearsal only exercised the database claim function, with the temporary test job removed after verification.
