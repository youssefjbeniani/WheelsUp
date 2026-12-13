import { deepStrictEqual, equal, ok } from "node:assert/strict";

Deno.test("assistant origin, staff access, request limits and provider boundaries", async () => {
  const originalFetch = globalThis.fetch;
  const originalServe = Deno.serve;
  const originalEnv = Deno.env.get;
  type Handler = (request: Request) => Promise<Response>;
  let handler: Handler | undefined;
  const origin = "https://frontend.example.invalid";
  const fixtureEnv: Record<string, string> = {
    ASSISTANT_ALLOWED_ORIGINS: origin,
    SUPABASE_URL: "https://database.example.invalid",
    SUPABASE_ANON_KEY: "fixture-public",
    GEMINI_API_KEY: "fixture-gemini",
  };
  let allowed = true;
  let role = "instructor";
  const requests: string[] = [];

  try {
    Reflect.set(Deno, "serve", (receive: Handler) => { handler = receive; });
    Deno.env.get = name => fixtureEnv[name];
    globalThis.fetch = async (input, init) => {
      const request = new Request(input, init);
      const url = new URL(request.url);
      equal(url.origin, fixtureEnv.SUPABASE_URL);
      requests.push(url.pathname);
      if (url.pathname === "/auth/v1/user") {
        if (request.headers.get("Authorization") === "Bearer expired-fixture-token") {
          return Response.json({ msg: "Expired fixture" }, { status: 401 });
        }
        return Response.json({ id: "00000000-0000-4000-8000-000000000001" });
      }
      if (url.pathname === "/rest/v1/user_roles") return Response.json([{ role }]);
      equal(url.pathname, "/rest/v1/rpc/allow_assistant_request");
      return Response.json(allowed);
    };
    await import("./index.ts");
    ok(handler);
    const endpoint = "https://function.example.invalid/";
    const invoke = (options: { authorization?: string; mediaType?: string; body?: string } = {}) => handler!(
      new Request(endpoint, {
        method: "POST",
        headers: {
          Origin: origin,
          "Content-Type": options.mediaType ?? "application/json",
          Authorization: options.authorization ?? "Bearer staff-fixture-token",
        },
        body: options.body ?? JSON.stringify({ mode: "general", message: "Affiche les coordonnées de nos élèves." }),
      }),
    );

    const rejectedOrigin = await handler(new Request(endpoint, {
      method: "OPTIONS", headers: { Origin: "https://unlisted.example.invalid" },
    }));
    equal(rejectedOrigin.status, 403);
    equal(rejectedOrigin.headers.has("Access-Control-Allow-Origin"), false);
    const preflight = await handler(new Request(endpoint, { method: "OPTIONS", headers: { Origin: origin } }));
    equal(preflight.status, 204);
    equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
    equal((await invoke({ authorization: "" })).status, 401);
    deepStrictEqual(requests, []);
    equal((await invoke({ authorization: "Bearer expired-fixture-token" })).status, 401);
    role = "user";
    equal((await invoke()).status, 403);
    role = "instructor";
    equal((await invoke({ mediaType: "text/plain" })).status, 415);
    equal((await invoke({ body: '{"message":"fragment' })).status, 400);
    equal((await invoke({ body: JSON.stringify({ message: "a".repeat(65_536) }) })).status, 400);
    allowed = false;
    equal((await invoke()).status, 429);
    allowed = true;

    const school = await invoke();
    equal(school.status, 200);
    equal(school.headers.get("Cache-Control"), "no-store");
    equal((await school.json()).source, "school");
    const privateDetails = await invoke({
      body: JSON.stringify({ mode: "general", message: "Écris un message pour fixture@example.invalid" }),
    });
    equal(privateDetails.status, 400);
    equal((await privateDetails.json()).error, "private_details");
  } finally {
    Reflect.set(Deno, "serve", originalServe);
    Deno.env.get = originalEnv;
    globalThis.fetch = originalFetch;
  }
});
