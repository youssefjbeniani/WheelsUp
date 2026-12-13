import { deepStrictEqual, equal, ok } from "node:assert/strict";
import type { Reminder } from "./email.ts";

Deno.test("reminder worker rejects unauthorized callers, skips stale work, and reuses the delivery key on retry", async () => {
  const originalFetch = globalThis.fetch;
  const originalServe = Deno.serve;
  const originalEnv = Deno.env.get;
  type Handler = (request: Request) => Promise<Response>;
  let handler: Handler | undefined;
  const secret = "synthetic-fixture-scheduler-credential";
  const fixtureEnv: Record<string, string> = {
    SUPABASE_URL: "https://database.example.invalid",
    SUPABASE_SERVICE_ROLE_KEY: "fixture-service",
    REMINDER_JOB_SECRET: secret,
    RESEND_API_KEY: "fixture-email-key",
    REMINDER_FROM_EMAIL: "sender@example.invalid",
  };
  const delivery: Reminder = {
    delivery_id: "fixture-delivery",
    attempt: 1,
    kind: "lesson",
    recipient: "learner@example.invalid",
    event_at: "2026-12-12T12:00:00Z",
    has_time: true,
    school_name: "Synthetic school",
    location: null,
  };
  let claims = 0;
  let eligible = false;
  let currentAttempt = 1;
  let updateMatchesClaim = true;
  const providerKeys: string[] = [];
  const updates: Record<string, unknown>[] = [];

  try {
    Reflect.set(Deno, "serve", (receive: Handler) => { handler = receive; });
    Deno.env.get = (name) => fixtureEnv[name];
    globalThis.fetch = async (input, init) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      if (url.hostname === "api.resend.com") {
        providerKeys.push(request.headers.get("Idempotency-Key") ?? "");
        return new Response(null, { status: providerKeys.length === 1 ? 503 : 200 });
      }
      equal(url.origin, fixtureEnv.SUPABASE_URL);
      if (url.pathname.endsWith("/claim_school_reminders")) {
        claims++;
        return Response.json([{ ...delivery, attempt: currentAttempt }]);
      }
      if (url.pathname.endsWith("/reminder_is_current")) {
        const body = await request.json();
        equal(body.p_attempt, currentAttempt);
        equal(body.p_recipient, delivery.recipient);
        return Response.json(eligible);
      }
      equal(url.pathname, "/rest/v1/reminder_deliveries");
      equal(request.method, "PATCH");
      equal(url.searchParams.get("status"), "eq.sending");
      equal(url.searchParams.get("attempts"), "eq." + currentAttempt);
      if (!eligible) ok(url.searchParams.get("next_attempt_at")?.startsWith("gt."));
      updates.push(await request.json());
      return Response.json(updateMatchesClaim ? { id: delivery.delivery_id } : null);
    };
    await import("./index.ts");
    ok(handler);
    const invoke = (method: string, authorized = true) => handler!(new Request("https://fixture.example.invalid", {
      method, headers: authorized ? { "x-wheelsup-reminder-key": secret } : {},
    }));

    equal((await invoke("GET")).status, 405);
    equal((await invoke("POST", false)).status, 401);
    equal(claims, 0);

    const skipped = await invoke("POST");
    equal(skipped.status, 200);
    deepStrictEqual(await skipped.json(), { sent: 0, failed: 0, skipped: 1, databaseErrors: 0 });
    equal(providerKeys.length, 0);
    equal(updates.at(-1)?.error_code, "no_longer_eligible");

    eligible = true;
    const first = await invoke("POST");
    equal((await first.json()).failed, 1);
    equal(updates.at(-1)?.error_code, "provider_unavailable");
    ok(updates.at(-1)?.next_attempt_at);

    currentAttempt = 2;
    const retry = await invoke("POST");
    equal((await retry.json()).sent, 1);
    equal(updates.at(-1)?.status, "sent");
    deepStrictEqual(providerKeys, ["wheelsup-reminder/fixture-delivery", "wheelsup-reminder/fixture-delivery"]);

    eligible = false;
    updateMatchesClaim = false;
    const lost = await invoke("POST");
    equal(lost.status, 500);
    deepStrictEqual(await lost.json(), { sent: 0, failed: 0, skipped: 0, databaseErrors: 1 });
    equal(providerKeys.length, 2);
  } finally {
    Reflect.set(Deno, "serve", originalServe);
    Deno.env.get = originalEnv;
    globalThis.fetch = originalFetch;
  }
});
