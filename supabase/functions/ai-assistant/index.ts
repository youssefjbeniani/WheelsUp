import { createClient } from "npm:@supabase/supabase-js@2.93.3";
import { isAssistantTopic, refersToSchoolRecords, resolveAssistantTopic, resolveAutomaticTopic } from "./questions.ts";
import { assistantPromptLimit, hasPrivateDetails, readAssistantHistory } from "./conversation.ts";

const corsHeaders = {
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Cache-Control": "no-store",
  "Vary": "Origin",
};
const maxRequestBytes = 65_536;
const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Tunis", year: "numeric", month: "2-digit", day: "2-digit",
});

async function readInput(req: Request) {
  const reader = req.body?.getReader();
  if (!reader) throw new Error("missing body");
  const decoder = new TextDecoder();
  let bytes = 0;
  let body = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) return JSON.parse(body + decoder.decode());
    bytes += value.byteLength;
    if (bytes > maxRequestBytes) {
      await reader.cancel();
      throw new Error("request too large");
    }
    body += decoder.decode(value, { stream: true });
  }
}

function verify<T>({ data, error }: { data: T; error: unknown }): T {
  if (error) throw new Error("school query failed");
  return data;
}

Deno.serve(async (req) => {
  const allowedOrigins = Deno.env.get("ASSISTANT_ALLOWED_ORIGINS")?.split(",").map(value => value.trim()).filter(Boolean) ?? [];
  const origin = req.headers.get("Origin");
  const headers = new Headers(corsHeaders);
  if (origin && allowedOrigins.length && !allowedOrigins.includes(origin)) {
    return Response.json({ error: "forbidden" }, { status: 403, headers });
  }
  if (origin) headers.set("Access-Control-Allow-Origin", allowedOrigins.length ? origin : "*");
  const respond = (status: number, body: { error?: string; reply?: string; source?: "school" | "gemini" }) =>
    Response.json(body, { status, headers });

  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return respond(405, { error: "method" });

  const token = req.headers.get("Authorization")?.match(/^Bearer ([^ ]+)$/i)?.[1];
  if (!token) return respond(401, { error: "unauthorized" });
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !key) return respond(503, { error: "unavailable" });

  const signal = AbortSignal.timeout(15_000);
  let geminiSignal: AbortSignal | undefined;
  const supabase = createClient(url, key, {
    global: {
      headers: { Authorization: "Bearer " + token },
      fetch: (input, init) => fetch(input, { ...init, signal }),
    },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  try {
    const identity = await supabase.auth.getUser(token);
    if (identity.error || !identity.data.user) return respond(401, { error: "unauthorized" });
    const roles = verify(await supabase.from("user_roles").select("role").eq("user_id", identity.data.user.id));
    if (!roles?.some(row => row.role === "admin" || row.role === "instructor")) return respond(403, { error: "forbidden" });

    if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get("Content-Type") ?? "")) {
      return respond(415, { error: "invalid_request" });
    }
    let input;
    try {
      input = await readInput(req);
    } catch {
      return respond(400, { error: "invalid_request" });
    }
    const message = typeof input?.message === "string" ? input.message.trim() : "";
    if (!message || message.length > assistantPromptLimit) {
      return respond(400, { error: "invalid_request" });
    }
    const allowed = verify(await supabase.rpc("allow_assistant_request"));
    if (!allowed) return respond(429, { error: "rate_limit" });

    const automatic = input.mode === "auto";
    const schoolOnly = !automatic && input.mode !== "general";
    const topic = isAssistantTopic(input.topic)
      ? input.topic
      : automatic
        ? resolveAutomaticTopic(message)
        : schoolOnly ? resolveAssistantTopic(message) : undefined;
    const today = dateFormatter.format(new Date());
    const monthStart = today.slice(0, 7) + "-01";
    const language = input.language === "tn" ? "tn" : "fr";
    const exactCount = async (query: PromiseLike<{ count: number | null; error: unknown }>) => {
      const { count, error } = await query;
      if (error || count === null) throw new Error("count failed");
      return count;
    };

    // Quick actions execute fixed, caller-scoped aggregate queries. No school
    // records, contacts or finance totals are sent to Gemini.
    if (topic === "students") {
      const active = await exactCount(supabase.from("students").select("id", { count: "exact", head: true }).eq("status", "active"));
      return respond(200, { source: "school", reply: language === "tn" ? "عدد التلامذة الناشطين: " + active : "Élèves actifs : " + active });
    }
    if (topic === "month") {
      const [students, lessons, exams] = await Promise.all([
        exactCount(supabase.from("students").select("id", { count: "exact", head: true }).gte("registration_date", monthStart).lte("registration_date", today)),
        exactCount(supabase.from("lessons").select("id", { count: "exact", head: true }).eq("status", "completed").gte("scheduled_date", monthStart).lte("scheduled_date", today)),
        exactCount(supabase.from("exams").select("id", { count: "exact", head: true }).eq("result", "pass").gte("exam_date", monthStart).lte("exam_date", today)),
      ]);
      return respond(200, { source: "school", reply: language === "tn"
        ? "- ترسيمات جديدة: " + students + "\n- حصص كملوا: " + lessons + "\n- امتحانات نجحوا فيهم: " + exams
        : "- Nouvelles inscriptions : " + students + "\n- Leçons terminées : " + lessons + "\n- Examens réussis : " + exams });
    }
    if (topic === "exams") {
      const examLabels: Record<string, string> = language === "tn"
        ? { theory: "كود", practical: "سياقة", parking: "باركينغ" }
        : { theory: "Code", practical: "Conduite", parking: "Parking" };
      const exams = verify(await supabase.from("exams").select("exam_date,exam_type,exam_time")
        .eq("result", "pending").gte("exam_date", today).order("exam_date").order("exam_time").limit(8));
      const reply = exams?.length ? exams.map(e => "- " + e.exam_date + (e.exam_time ? " " + e.exam_time.slice(0, 5) : "") +
        " " + (examLabels[e.exam_type] ?? e.exam_type)).join("\n") :
        language === "tn" ? "ما فمّاش امتحانات مبرمجة توّا." : "Aucun examen à venir.";
      return respond(200, { source: "school", reply });
    }
    if (topic === "payments") {
      const pending = await exactCount(supabase.from("payments").select("id", { count: "exact", head: true }).eq("status", "pending"));
      return respond(200, { source: "school", reply: language === "tn" ? "عدد الخلاصات اللي مازالوا في الانتظار: " + pending : "Paiements en attente : " + pending });
    }

    if (schoolOnly || refersToSchoolRecords(message)) {
      return respond(200, {
        source: "school",
        reply: language === "tn"
          ? "ننجّم نعطيك عدد التلامذة الناشطين، ملخّص الشهر، الامتحانات الجاية والخلاص اللي مازال في الانتظار. كان تحب تفاصيل أكثر، حلّ القسم اللي يلزمك."
          : "Je peux vous donner le nombre d’élèves actifs, le résumé du mois, les prochains examens et les paiements en attente. Pour consulter un dossier ou un détail, ouvrez la rubrique correspondante.",
      });
    }

    if (hasPrivateDetails(message)) return respond(400, { error: "private_details" });

    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    if (!geminiKey) return respond(503, { error: "ai_unconfigured" });

    const history = readAssistantHistory(input.history);
    const contents = history.flatMap(({ question, answer }) => [
      { role: "user", parts: [{ text: question }] },
      { role: "model", parts: [{ text: answer }] },
    ]);
    contents.push({ role: "user", parts: [{ text: message }] });

    const body = JSON.stringify({
      systemInstruction: {
        parts: [{ text: "Tu es Secrétaire, un assistant généraliste du personnel de WheelsUp. Réponds directement, avec le niveau de détail adapté. " +
          "Aide notamment à expliquer, rédiger, traduire, réfléchir et coder. Tiens compte des échanges précédents pour les questions de suivi. " +
          (language === "tn"
            ? "Par défaut, réponds en derja tunisienne naturelle, écrite en caractères arabes, y compris si la personne écrit en arabe standard ou en arabizi. Si elle demande explicitement une autre langue, utilise-la."
            : "Réponds dans la langue demandée ou utilisée par la personne. En cas de doute, réponds en français.") +
          " Tu n’as aucun accès à l’école, aux élèves, aux dossiers ou aux paiements. Ne prétends jamais lire ou modifier ces données." }],
      },
      contents,
      generationConfig: { maxOutputTokens: 1_600 },
    });
    const generate = (model: string, timeout: number) => {
      geminiSignal = AbortSignal.timeout(timeout);
      return fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent", {
        method: "POST",
        headers: { "x-goog-api-key": geminiKey, "Content-Type": "application/json" },
        body,
        signal: geminiSignal,
      });
    };

    let gemini = await generate("gemini-3.5-flash-lite", 12_000).catch(() => null);
    if (!gemini || [502, 503, 504].includes(gemini.status)) {
      await gemini?.body?.cancel().catch(() => undefined);
      gemini = await generate("gemini-3.1-flash-lite", 18_000);
    }

    if (gemini.status === 429) return respond(429, { error: "rate_limit" });
    if (!gemini.ok) {
      const failure = await gemini.json().catch(() => null);
      const reason = /location|region/i.test(failure?.error?.message ?? "") ? "location"
        : failure?.error?.details?.some((detail: { reason?: string }) => detail.reason === "API_KEY_INVALID") ? "invalid_key"
        : /^[A-Z_]+$/.test(failure?.error?.status ?? "") ? failure.error.status : "unknown";
      console.error("Gemini request rejected", gemini.status, reason);
      return respond(502, { error: "gemini_unavailable" });
    }

    const result = await gemini.json();
    const parts = result.candidates?.[0]?.content?.parts as Array<{ text?: string; thought?: boolean }> | undefined;
    const reply = parts?.filter(part => !part.thought && typeof part.text === "string")
      .map(part => part.text).join("").trim();
    if (!reply) return respond(422, { error: "no_answer" });
    return respond(200, { source: "gemini", reply: reply.slice(0, 7_000) });
  } catch {
    const deadlineReached = geminiSignal ? geminiSignal.aborted : signal.aborted;
    console.error("Assistant request failed", deadlineReached ? "deadline" : "internal");
    return respond(deadlineReached ? 504 : 503, { error: "unavailable" });
  }
});
