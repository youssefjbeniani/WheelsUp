# WheelsUp

WheelsUp is a French and Tunisian Arabic driving-school management app. Staff can schedule lessons, manage instructors and vehicles, record driving, theory and parking exams, and issue payment receipts.

**[Try the live demo](https://wheelsup-tn.netlify.app/)** · [Open the dashboard](https://wheelsup-tn.netlify.app/demo/)

![WheelsUp’s read-only dashboard showing a fictional driving school’s upcoming lessons and activity summary](docs/demo-dashboard.webp)

**Status.** The public preview is read-only, uses fictional data and requires no sign-in. Explore the schedule, exam results and sample receipts in French or Tunisian Arabic. The full staff workflows require a configured Supabase project and a test staff account.

**My contribution.** I built this personal project around lesson scheduling, student records, exams and payment receipts, with a French and Tunisian Arabic interface. I also published the read-only preview so these workflows can be explored without a school account.

The frontend uses React, TypeScript and Vite. Supabase provides Auth, PostgreSQL, private document storage and Edge Functions. The source package contains no school database, login credentials or project connection. Use a fresh Supabase project and synthetic records to explore the app.

## Run locally

Before signing in, apply the [database migrations](supabase/migrations/) in filename order and set up an approved test staff account.

Use a current Node.js 24 LTS release and npm. This checkout uses Vitest 5 and Vite 8.

1. From this directory, install the locked dependencies with `npm ci`.
2. If `.env.local` is missing, copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from your own development project.
3. Run `npm run dev` and open [WheelsUp sign-in](http://127.0.0.1:8081/auth). Use a staff account approved in the development project.

On Windows, use `npm.cmd` in place of `npm` if PowerShell blocks the npm script shim. In PowerShell, `Copy-Item .env.example .env.local` creates the local environment file.

Vite exposes `VITE_` variables in the browser. Use the Supabase publishable key there. Store service-role keys, provider credentials, and Edge Function secrets in Supabase.

This edition prompts staff for MFA by default. Enable TOTP in Supabase Auth. The frontend setting `VITE_REQUIRE_STAFF_MFA` controls the prompt only. Enforce MFA separately in database, storage and Edge Function policies before working with sensitive data.

The optional snapshot test in `scripts/verify-security-db.mjs` requires an explicitly approved synthetic source in `WHEELSUP_FIXTURE_PROJECT_REF`. Never commit snapshots or real student documents.

## Before pushing

After cloning, review the hook and run `git config --local core.hooksPath .githooks` once in this checkout. The pre-push hook checks outgoing Git history for common credential patterns and sensitive file names. It runs locally and needs Node.js. Review `git diff --cached` before committing. Keep student records, exported data, local credentials and audit notes outside Git.

## Build and verify

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Check the app and Vite TypeScript configuration |
| `npm run lint` | Run ESLint |
| `npm test` | Run the Vitest suite once |
| `npm run build` | Build the frontend into `dist/` |
| `npm run preview` | Serve the built frontend for a local check |
| `npm run security:secrets` | Scan source, local configuration and build assets for credential signatures |
| `npm audit` | Check the npm lockfile against current registry advisories |

## Backend and hosting

- The database schema and its history live in `supabase/migrations/`. Each school uses a separate Supabase project.
- Configure Auth with the frontend URL and allow redirects to `/auth/callback` and `/reset-password` on that origin. The local defaults are in [`supabase/config.toml`](supabase/config.toml). For Google and Apple sign-in, register `https://<project-ref>.supabase.co/auth/v1/callback` with the provider and configure that provider in Supabase.
- Set `VITE_AI_ASSISTANT_ENABLED=true` to expose Secrétaire for staff. The `ai-assistant` Edge Function handles school shortcuts and general questions. General questions require the server-side `GEMINI_API_KEY` secret.
- Set up the `school-reminders` Edge Function, Cron job, and email sender using the [reminders runbook](supabase/REMINDERS.md).
- For a hosted frontend, publish `dist/` with a fallback to `index.html` for app routes. Supply the intended Supabase URL and publishable key at build time and add the hosted Auth redirect URLs. Verify database policies, private storage, staff MFA and Edge Function permissions in an isolated project before using real records.
