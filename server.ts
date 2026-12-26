import "dotenv/config";
import express from "express";
import type { Request, Response, NextFunction } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";
const DAILY_KIT_LIMIT = 20;
const DAILY_SHRINK_LIMIT = 30;
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-helium"] as const;
const MODEL_TIMEOUT_MS = 25_000;

interface RateBucket {
  day: string;
  kits: number;
  shrinks: number;
}

const rateBuckets = new Map<string, RateBucket>();

function getUtcDayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getNextUtcMidnightIso(): string {
  const now = new Date();
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0),
  );
  return next.toISOString();
}

function getClientKey(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  const rawIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === "string"
      ? forwarded.split(",")[0]
      : req.socket.remoteAddress || "unknown";
  const ip = rawIp.trim().slice(0, 64) || "unknown";

  const clientIdHeader = req.headers["x-client-id"];
  const rawClientId = typeof clientIdHeader === "string" ? clientIdHeader.trim() : "";
  const validClientId = /^[a-zA-Z0-9-]{8,64}$/.test(rawClientId) ? rawClientId : "";

  return validClientId ? `${ip}::${validClientId}` : ip;
}

function getIpKey(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  const rawIp = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === "string"
      ? forwarded.split(",")[0]
      : req.socket.remoteAddress || "unknown";
  return `ip::${rawIp.trim().slice(0, 64) || "unknown"}`;
}

function readBucket(key: string): RateBucket {
  const today = getUtcDayKey();
  const existing = rateBuckets.get(key);
  if (!existing || existing.day !== today) {
    const fresh: RateBucket = { day: today, kits: 0, shrinks: 0 };
    rateBuckets.set(key, fresh);
    // Occasional lightweight cleanup to prevent unbounded growth
    if (rateBuckets.size > 2000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.day !== today) {
          rateBuckets.delete(k);
        }
      }
    }
    return fresh;
  }
  return existing;
}

function getRemainingQuota(req: Request) {
  const bucket = readBucket(getClientKey(req));
  const ipBucket = readBucket(getIpKey(req));
  const used = Math.max(bucket.kits, Math.floor(ipBucket.kits / 3));
  const remaining = Math.max(0, DAILY_KIT_LIMIT - Math.min(bucket.kits, DAILY_KIT_LIMIT));
  const ipBlocked = ipBucket.kits >= DAILY_KIT_LIMIT * 3;
  return {
    limit: DAILY_KIT_LIMIT,
    used: Math.min(used, DAILY_KIT_LIMIT),
    remaining: ipBlocked ? 0 : remaining,
    resetAt: getNextUtcMidnightIso(),
  };
}

function getSafeBaseUrl(): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // Fallback below
    }
  }
  return "https://donein5.vercel.app";
}

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function isRetryableError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number })?.status;
  if (status === 404 || status === 429 || status === 503 || status === 504 || status === 500) {
    return true;
  }
  return /timeout|timed out|temporarily unavailable|overloaded|ECONNRESET|ETIMEDOUT|Empty response|Unexpected|JSON/i.test(
    message,
  );
}

function isAuthOrConfigError(err: unknown): boolean {
  const status = (err as { status?: number })?.status;
  const rawMessage = err instanceof Error ? err.message : String(err);
  return (
    status === 403 ||
    (status === 400 && /API_KEY_INVALID|API key/i.test(rawMessage)) ||
    /PERMISSION_DENIED/i.test(rawMessage)
  );
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const status = (err as { status?: number })?.status;
  const rawMessage = err instanceof Error ? err.message : String(err);

  if (status === 400 && /API_KEY_INVALID|API key/i.test(rawMessage)) {
    return {
      status: 403,
      message: "Gemini API key is invalid. Please check your key in Settings > Secrets.",
    };
  }
  if (status === 403 || /PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      message: "Permission denied by the Gemini API. Please check your key in Settings > Secrets.",
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
    return {
      status: 429,
      message: "The Gemini API quota is temporarily reached. Please wait a minute and try again.",
    };
  }
  if (/timeout|timed out|ETIMEDOUT/i.test(rawMessage) || status === 504) {
    return {
      status: 504,
      message: "The AI took too long to respond. Please try again.",
    };
  }
  if (status === 404 || /NOT_FOUND/i.test(rawMessage)) {
    return {
      status: 502,
      message: "The configured Gemini model is temporarily unavailable. Please try again shortly.",
    };
  }
  return {
    status: 502,
    message: "Could not generate your Execution Kit right now. Please try again in a moment.",
  };
}

function logRouteError(route: string, model: string, err: unknown): void {
  const status = (err as { status?: number })?.status ?? "unknown";
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[${route}] model=${model} status=${status} error=${message.slice(0, 300)}`);
}

const VALID_CATEGORIES = new Set(["Message", "Phone Call", "Admin/Errand", "Personal"]);

interface RawObjection {
  scenario?: unknown;
  reply?: unknown;
}

interface RawKitPayload {
  task_title?: unknown;
  category?: unknown;
  micro_step?: unknown;
  subject_line?: unknown;
  est_minutes_saved?: unknown;
  drafts?: {
    polite?: unknown;
    direct?: unknown;
    firm?: unknown;
  };
  call_script?: unknown;
  checklist?: unknown;
  objections?: unknown;
}

function normalizeObjections(raw: unknown): Array<{ scenario: string; reply: string }> {
  const list = Array.isArray(raw)
    ? raw
        .map((item) => {
          const obj = item && typeof item === "object" ? (item as RawObjection) : {};
          const scenario =
            typeof obj.scenario === "string" ? obj.scenario.trim().slice(0, 140) : "";
          const reply =
            typeof obj.reply === "string" ? obj.reply.trim().slice(0, 600) : "";
          if (!scenario || !reply) return null;
          return { scenario, reply };
        })
        .filter((x): x is { scenario: string; reply: string } => x !== null)
        .slice(0, 2)
    : [];

  while (list.length < 2) {
    list.push(
      list.length === 0
        ? {
            scenario: "They ask to push it off or say they are busy",
            reply:
              "No problem at all — I understand you have a lot on. Could we lock in a specific date and time this week so neither of us has to chase it?",
          }
        : {
            scenario: "They say they cannot give you what you asked for",
            reply:
              "I hear you. What is the closest option you can confirm today so we can get this wrapped up?",
          },
    );
  }
  return list;
}

function normalizeKit(raw: RawKitPayload) {
  const asCleanString = (val: unknown, fallback: string, maxLen: number): string => {
    if (typeof val !== "string") return fallback;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  };

  const titleWords = asCleanString(raw.task_title, "Finish Quick Task", 80)
    .split(/\s+/)
    .slice(0, 6)
    .join(" ");

  const rawCategory = asCleanString(raw.category, "Admin/Errand", 32);
  const category = VALID_CATEGORIES.has(rawCategory)
    ? (rawCategory as "Message" | "Phone Call" | "Admin/Errand" | "Personal")
    : "Admin/Errand";

  const draftsObj = raw.drafts && typeof raw.drafts === "object" ? raw.drafts : {};
  const polite = asCleanString(
    draftsObj.polite,
    "Hi! Reaching out briefly about this — could we sort it out when you have a moment? Thanks so much.",
    1500,
  );
  const direct = asCleanString(
    draftsObj.direct,
    "Hi, quick note to follow up on this. Please let me know the next step today.",
    1500,
  );
  const firm = asCleanString(
    draftsObj.firm,
    "Hi, I need a clear update on this as soon as possible. Please confirm how and when we can resolve it.",
    1500,
  );

  const callScript = Array.isArray(raw.call_script)
    ? raw.call_script
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim().slice(0, 260))
        .slice(0, 3)
    : [];

  while (callScript.length < 3) {
    callScript.push(
      callScript.length === 0
        ? "State your name and why you are calling in one sentence."
        : callScript.length === 1
          ? "Ask clearly for the specific outcome or date you need."
          : "Write down the confirmation number, name, or agreed next step.",
    );
  }

  const checklist = Array.isArray(raw.checklist)
    ? raw.checklist
        .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
        .map((item) => item.trim().slice(0, 180))
        .slice(0, 3)
    : [];

  while (checklist.length < 2) {
    checklist.push(
      checklist.length === 0
        ? "Open the right app, chat, or email thread."
        : "Review any names, dates, or order numbers before sending.",
    );
  }

  const rawMins =
    typeof raw.est_minutes_saved === "number" && Number.isFinite(raw.est_minutes_saved)
      ? Math.round(raw.est_minutes_saved)
      : category === "Phone Call"
        ? 18
        : category === "Admin/Errand"
          ? 15
          : 12;
  const est_minutes_saved = Math.min(30, Math.max(5, rawMins));

  return {
    task_title: titleWords || "Finish Quick Task",
    category,
    micro_step: asCleanString(
      raw.micro_step,
      "Open the thread or phone keypad so the task is right in front of you.",
      280,
    ),
    subject_line: asCleanString(raw.subject_line, titleWords || "Quick follow-up", 120),
    est_minutes_saved,
    drafts: { polite, direct, firm },
    call_script: callScript,
    checklist,
    objections: normalizeObjections(raw.objections),
  };
}

function parseJsonResponse(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("Invalid JSON returned by Gemini API");
  }
}

function extractOutputText(interaction: unknown): string {
  const obj = interaction as {
    output_text?: unknown;
    outputs?: Array<{ type?: string; text?: unknown }>;
  };
  if (typeof obj?.output_text === "string" && obj.output_text.trim()) {
    return obj.output_text;
  }
  if (Array.isArray(obj?.outputs)) {
    const text = obj.outputs
      .filter((part) => typeof part?.text === "string")
      .map((part) => part.text as string)
      .join("\n")
      .trim();
    if (text) return text;
  }
  return "";
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Request timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runJsonInteraction<T>(
  ai: GoogleGenAI,
  route: string,
  options: {
    input: string;
    systemInstruction: string;
    schema: Record<string, unknown>;
  },
): Promise<T> {
  let lastError: unknown = null;

  for (let i = 0; i < GEMINI_MODELS.length; i++) {
    const model = GEMINI_MODELS[i];
    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model,
          input: options.input,
          system_instruction: options.systemInstruction,
          generation_config: { thinking_level: "minimal" },
          store: false,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: options.schema,
          },
        }),
        MODEL_TIMEOUT_MS,
      );

      const rawText = extractOutputText(interaction);
      if (!rawText) {
        throw new Error("Empty response from Gemini API");
      }

      return parseJsonResponse(rawText) as T;
    } catch (err) {
      lastError = err;
      logRouteError(route, model, err);
      if (isAuthOrConfigError(err)) {
        throw err;
      }
      if (i < GEMINI_MODELS.length - 1 && isRetryableError(err)) {
        continue;
      }
      throw err;
    }
  }

  throw lastError ?? new Error("All Gemini models failed");
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));

app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

app.get("/robots.txt", (_req: Request, res: Response) => {
  const baseUrl = getSafeBaseUrl();
  res
    .type("text/plain")
    .send(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get("/sitemap.xml", (_req: Request, res: Response) => {
  const baseUrl = getSafeBaseUrl();
  res
    .type("application/xml")
    .send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${baseUrl}/</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`,
    );
});

app.get("/api/quota", (req: Request, res: Response) => {
  res.json(getRemainingQuota(req));
});

app.post("/api/generate-kit", async (req: Request, res: Response) => {
  const taskRaw = req.body?.task;
  if (typeof taskRaw !== "string") {
    res.status(400).json({ error: "Please enter a task to break down." });
    return;
  }

  const task = taskRaw.trim();
  if (task.length < 3) {
    res.status(400).json({ error: "Please describe the task in a few words." });
    return;
  }
  if (task.length > 1000) {
    res.status(400).json({ error: "Please keep your task description under 1,000 characters." });
    return;
  }

  const quota = getRemainingQuota(req);
  if (quota.remaining <= 0) {
    res.status(429).json({
      error: "You have reached the daily limit of 20 Execution Kits. Your quota resets at midnight UTC.",
      quota,
    });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: "Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.",
    });
    return;
  }

  const systemInstruction = [
    "You are DoneIn5, a calm, practical anti-procrastination execution coach.",
    "Turn the user's nagging life-admin task into an immediately actionable Execution Kit.",
    "Rules:",
    "- task_title: max 6 words, clear natural title case.",
    "- category: strictly one of 'Message', 'Phone Call', 'Admin/Errand', or 'Personal'.",
    "- micro_step: ONE ridiculously easy 30-second physical starting action (no vague advice).",
    "- subject_line: short natural email subject line (4-8 words, no quotes).",
    "- est_minutes_saved: realistic integer from 5 to 30 estimating total time + mental stress saved by knocking this out now.",
    "- drafts: three ready-to-send messages (polite, direct, firm). Natural human voice, concise (2-5 sentences), no corporate buzzwords, use simple placeholders like [Name] or [Order #] only if genuinely needed.",
    "- call_script: exactly 3 concise bullet points (opening, core ask, closing confirmation) for phone or in-person conversations.",
    "- checklist: 2 to 3 concrete quick prep items.",
    "- objections: exactly 2 likely pushback scenarios tailored to this exact task (e.g. 'They say no openings until next month', 'They ask to delay payment', 'They seem disappointed'), each with a calm, ready-to-copy reply (1-3 sentences).",
    "Return valid JSON matching the requested schema.",
  ].join("\n");

  const schema = {
    type: "object",
    properties: {
      task_title: { type: "string", description: "Short summary of the task, max 6 words." },
      category: {
        type: "string",
        enum: ["Message", "Phone Call", "Admin/Errand", "Personal"],
      },
      micro_step: {
        type: "string",
        description: "The easiest 30-second physical starting action.",
      },
      subject_line: {
        type: "string",
        description: "Concise email subject line for this task.",
      },
      est_minutes_saved: {
        type: "integer",
        description: "Realistic integer between 5 and 30 for minutes of time and stress saved.",
      },
      drafts: {
        type: "object",
        properties: {
          polite: { type: "string", description: "Warm, considerate ready-to-send message." },
          direct: { type: "string", description: "Clear, concise, friendly-neutral message." },
          firm: { type: "string", description: "Confident, boundary-setting, professional message." },
        },
        required: ["polite", "direct", "firm"],
      },
      call_script: {
        type: "array",
        items: { type: "string" },
        description: "Exactly 3 concise talking points for a phone or in-person conversation.",
      },
      checklist: {
        type: "array",
        items: { type: "string" },
        description: "2 to 3 quick prep steps to finish the task.",
      },
      objections: {
        type: "array",
        items: {
          type: "object",
          properties: {
            scenario: {
              type: "string",
              description: "Short realistic pushback scenario (under 14 words).",
            },
            reply: {
              type: "string",
              description: "Calm, ready-to-send response if they push back (1-3 sentences).",
            },
          },
          required: ["scenario", "reply"],
        },
        description: "Exactly 2 tailored pushback/objection scenarios with instant replies.",
      },
    },
    required: [
      "task_title",
      "category",
      "micro_step",
      "subject_line",
      "est_minutes_saved",
      "drafts",
      "call_script",
      "checklist",
      "objections",
    ],
  };

  try {
    const parsed = await runJsonInteraction<RawKitPayload>(ai, "generate-kit", {
      input: `Task the user has been putting off:\n${task}`,
      systemInstruction,
      schema,
    });
    const kit = normalizeKit(parsed);

    const clientBucket = readBucket(getClientKey(req));
    const ipBucket = readBucket(getIpKey(req));
    clientBucket.kits += 1;
    ipBucket.kits += 1;

    res.json({
      kit,
      quota: getRemainingQuota(req),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post("/api/shrink-step", async (req: Request, res: Response) => {
  const taskTitleRaw = req.body?.taskTitle;
  const currentStepRaw = req.body?.currentStep;
  const depthRaw = req.body?.depth;

  if (typeof taskTitleRaw !== "string" || typeof currentStepRaw !== "string") {
    res.status(400).json({ error: "Missing task step to shrink." });
    return;
  }

  const taskTitle = taskTitleRaw.trim().slice(0, 120);
  const currentStep = currentStepRaw.trim().slice(0, 320);
  const depth = typeof depthRaw === "number" && Number.isFinite(depthRaw) ? Math.min(Math.max(1, Math.round(depthRaw)), 5) : 1;

  if (!taskTitle || !currentStep) {
    res.status(400).json({ error: "Please provide a valid micro-step." });
    return;
  }

  const clientBucket = readBucket(getClientKey(req));
  if (clientBucket.shrinks >= DAILY_SHRINK_LIMIT) {
    res.status(429).json({
      error: "Daily Shrink It limit reached. Start with the step already in front of you!",
    });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: "Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.",
    });
    return;
  }

  try {
    const targetSeconds = depth >= 2 ? "10-second" : "15-second";
    const parsed = await runJsonInteraction<{ micro_step?: unknown }>(ai, "shrink-step", {
      input: `Task: ${taskTitle}\nCurrent step (still feels slightly too big): ${currentStep}\nBreak this into one tiny ${targetSeconds} physical action that requires zero mental effort.`,
      systemInstruction:
        "You shrink overwhelming steps into one tiny, concrete physical micro-action. Return JSON with a single 'micro_step' string (max 18 words, warm matter-of-fact tone, starts with an action verb).",
      schema: {
        type: "object",
        properties: {
          micro_step: {
            type: "string",
            description: "One tiny 10-to-15-second physical action.",
          },
        },
        required: ["micro_step"],
      },
    });
    const nextStep =
      typeof parsed.micro_step === "string" && parsed.micro_step.trim()
        ? parsed.micro_step.trim().slice(0, 220)
        : "";

    if (!nextStep) {
      throw new Error("Invalid micro_step in response");
    }

    clientBucket.shrinks += 1;
    res.json({ micro_step: nextStep });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post("/api/generate-objections", async (req: Request, res: Response) => {
  const taskTitleRaw = req.body?.taskTitle;
  const originalTaskRaw = req.body?.originalTask;

  if (typeof taskTitleRaw !== "string" || !taskTitleRaw.trim()) {
    res.status(400).json({ error: "Missing task title." });
    return;
  }

  const clientBucket = readBucket(getClientKey(req));
  if (clientBucket.shrinks >= DAILY_SHRINK_LIMIT) {
    res.status(429).json({
      error: "Daily quick-helper limit reached. Please try again tomorrow.",
    });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: "Gemini API key is not configured yet. Please add GEMINI_API_KEY in Settings > Secrets.",
    });
    return;
  }

  const taskTitle = taskTitleRaw.trim().slice(0, 120);
  const originalTask =
    typeof originalTaskRaw === "string" ? originalTaskRaw.trim().slice(0, 500) : taskTitle;

  try {
    const parsed = await runJsonInteraction<{ objections?: unknown }>(ai, "generate-objections", {
      input: `Task: ${taskTitle}\nDetails: ${originalTask}\nProvide 2 likely pushback scenarios if the other person resists or says no, and a calm, ready-to-copy reply for each.`,
      systemInstruction:
        "You write practical, calm pushback replies for everyday life-admin conversations. Return valid JSON with an 'objections' array of exactly 2 objects, each containing 'scenario' (short, under 14 words) and 'reply' (1-3 natural sentences).",
      schema: {
        type: "object",
        properties: {
          objections: {
            type: "array",
            items: {
              type: "object",
              properties: {
                scenario: { type: "string" },
                reply: { type: "string" },
              },
              required: ["scenario", "reply"],
            },
          },
        },
        required: ["objections"],
      },
    });
    clientBucket.shrinks += 1;
    res.json({ objections: normalizeObjections(parsed.objections) });
  } catch (err) {
    const mapped = mapGeminiError(err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

// Unknown API routes return clean JSON 404
app.all("/api/*", (_req: Request, res: Response) => {
  res.status(404).json({ error: "API route not found." });
});

async function startServer() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    } else {
      app.get("*", (_req: Request, res: Response) => {
        res.status(503).send("Build output not found. Run npm run build first.");
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DoneIn5 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start DoneIn5 server:", err);
  process.exit(1);
});
