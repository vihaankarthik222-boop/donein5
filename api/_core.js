import { GoogleGenAI } from "@google/genai";

export const DAILY_KIT_LIMIT = 20;
export const DAILY_SHRINK_LIMIT = 30;
const GEMINI_MODELS = ["gemini-3.5-flash-lite", "gemini-helium"];
const MODEL_TIMEOUT_MS = 25_000;
const MAX_BODY_BYTES = 16 * 1024;

const VALID_CATEGORIES = new Set(["Message", "Phone Call", "Admin/Errand", "Personal"]);

/** @type {Map<string, { day: string, kits: number, shrinks: number }>} */
const rateBuckets = new Map();

function getUtcDayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso() {
  const now = new Date();
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0),
  );
  return next.toISOString();
}

function getHeader(req, name) {
  const headers = req?.headers || {};
  const val = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(val)) return val[0] || "";
  return typeof val === "string" ? val : "";
}

function getRawIp(req) {
  const forwarded = getHeader(req, "x-forwarded-for");
  const raw = forwarded
    ? forwarded.split(",")[0]
    : req?.socket?.remoteAddress || "unknown";
  return String(raw).trim().slice(0, 64) || "unknown";
}

export function getClientKey(req) {
  const ip = getRawIp(req);
  const rawClientId = getHeader(req, "x-client-id").trim();
  const validClientId = /^[a-zA-Z0-9-]{8,64}$/.test(rawClientId) ? rawClientId : "";
  return validClientId ? `${ip}::${validClientId}` : ip;
}

export function getIpKey(req) {
  return `ip::${getRawIp(req)}`;
}

export function readBucket(key) {
  const today = getUtcDayKey();
  const existing = rateBuckets.get(key);
  if (!existing || existing.day !== today) {
    const fresh = { day: today, kits: 0, shrinks: 0 };
    rateBuckets.set(key, fresh);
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

export function getRemainingQuota(req) {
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

export function setSecurityHeaders(res) {
  if (typeof res?.setHeader === "function") {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  }
}

export function sendJson(res, status, data) {
  setSecurityHeaders(res);
  if (typeof res?.status === "function" && typeof res?.json === "function") {
    res.status(status).json(data);
    return;
  }
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}

export async function readJsonBody(req) {
  if (req && req.body && typeof req.body === "object") {
    return req.body;
  }
  if (typeof req?.body === "string") {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return await new Promise((resolve, reject) => {
    let raw = "";
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("BODY_TOO_LARGE"));
        req.destroy?.();
        return;
      }
      raw += chunk.toString("utf8");
    });
    req.on("end", () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        resolve({});
      }
    });
    req.on("error", reject);
  });
}

function createGeminiClient() {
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

function isRetryableError(err) {
  const message = err instanceof Error ? err.message : String(err);
  const status = err?.status;
  if (status === 404 || status === 429 || status === 503 || status === 504 || status === 500) {
    return true;
  }
  return /timeout|timed out|temporarily unavailable|overloaded|ECONNRESET|ETIMEDOUT|Empty response|Unexpected|JSON/i.test(
    message,
  );
}

function isAuthOrConfigError(err) {
  const status = err?.status;
  const rawMessage = err instanceof Error ? err.message : String(err);
  return (
    status === 403 ||
    (status === 400 && /API_KEY_INVALID|API key/i.test(rawMessage)) ||
    /PERMISSION_DENIED/i.test(rawMessage)
  );
}

function mapGeminiError(err) {
  const status = err?.status;
  const rawMessage = err instanceof Error ? err.message : String(err);

  if (status === 400 && /API_KEY_INVALID|API key/i.test(rawMessage)) {
    return {
      status: 403,
      message: "Gemini API key is invalid. Please check your GEMINI_API_KEY environment variable.",
    };
  }
  if (status === 403 || /PERMISSION_DENIED/i.test(rawMessage)) {
    return {
      status: 403,
      message: "Permission denied by the Gemini API. Please check your GEMINI_API_KEY environment variable.",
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

function logRouteError(route, model, err) {
  const status = err?.status ?? "unknown";
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[${route}] model=${model} status=${status} error=${message.slice(0, 300)}`);
}

function parseJsonResponse(text) {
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

function extractOutputText(interaction) {
  if (typeof interaction?.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text;
  }
  if (Array.isArray(interaction?.outputs)) {
    const text = interaction.outputs
      .filter((part) => typeof part?.text === "string")
      .map((part) => part.text)
      .join("\n")
      .trim();
    if (text) return text;
  }
  return "";
}

async function withTimeout(promise, timeoutMs) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`Request timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function runJsonInteraction(ai, route, options) {
  let lastError = null;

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

      return parseJsonResponse(rawText);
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

function normalizeObjections(raw) {
  const list = Array.isArray(raw)
    ? raw
        .map((item) => {
          const obj = item && typeof item === "object" ? item : {};
          const scenario =
            typeof obj.scenario === "string" ? obj.scenario.trim().slice(0, 140) : "";
          const reply =
            typeof obj.reply === "string" ? obj.reply.trim().slice(0, 600) : "";
          if (!scenario || !reply) return null;
          return { scenario, reply };
        })
        .filter((x) => x !== null)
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

function normalizeKit(raw) {
  const asCleanString = (val, fallback, maxLen) => {
    if (typeof val !== "string") return fallback;
    const trimmed = val.trim();
    return trimmed ? trimmed.slice(0, maxLen) : fallback;
  };

  const titleWords = asCleanString(raw?.task_title, "Finish Quick Task", 80)
    .split(/\s+/)
    .slice(0, 6)
    .join(" ");

  const rawCategory = asCleanString(raw?.category, "Admin/Errand", 32);
  const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : "Admin/Errand";

  const draftsObj = raw?.drafts && typeof raw.drafts === "object" ? raw.drafts : {};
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

  const callScript = Array.isArray(raw?.call_script)
    ? raw.call_script
        .filter((item) => typeof item === "string" && item.trim().length > 0)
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

  const checklist = Array.isArray(raw?.checklist)
    ? raw.checklist
        .filter((item) => typeof item === "string" && item.trim().length > 0)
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
    typeof raw?.est_minutes_saved === "number" && Number.isFinite(raw.est_minutes_saved)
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
      raw?.micro_step,
      "Open the thread or phone keypad so the task is right in front of you.",
      280,
    ),
    subject_line: asCleanString(raw?.subject_line, titleWords || "Quick follow-up", 120),
    est_minutes_saved,
    drafts: { polite, direct, firm },
    call_script: callScript,
    checklist,
    objections: normalizeObjections(raw?.objections),
  };
}

export async function handleQuota(req, res) {
  if (req.method && req.method !== "GET" && req.method !== "HEAD") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }
  sendJson(res, 200, getRemainingQuota(req));
}

export async function handleGenerateKit(req, res) {
  if (req.method && req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    if (err instanceof Error && err.message === "BODY_TOO_LARGE") {
      sendJson(res, 413, { error: "Request body is too large." });
      return;
    }
    sendJson(res, 400, { error: "Invalid request body." });
    return;
  }

  const taskRaw = body?.task;
  if (typeof taskRaw !== "string") {
    sendJson(res, 400, { error: "Please enter a task to break down." });
    return;
  }

  const task = taskRaw.trim();
  if (task.length < 3) {
    sendJson(res, 400, { error: "Please describe the task in a few words." });
    return;
  }
  if (task.length > 1000) {
    sendJson(res, 400, { error: "Please keep your task description under 1,000 characters." });
    return;
  }

  const quota = getRemainingQuota(req);
  if (quota.remaining <= 0) {
    sendJson(res, 429, {
      error: "You have reached the daily limit of 20 Execution Kits. Your quota resets at midnight UTC.",
      quota,
    });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    sendJson(res, 503, {
      error: "Gemini API key is not configured yet. Please add GEMINI_API_KEY in your server environment variables.",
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
    const parsed = await runJsonInteraction(ai, "generate-kit", {
      input: `Task the user has been putting off:\n${task}`,
      systemInstruction,
      schema,
    });
    const kit = normalizeKit(parsed);

    const clientBucket = readBucket(getClientKey(req));
    const ipBucket = readBucket(getIpKey(req));
    clientBucket.kits += 1;
    ipBucket.kits += 1;

    sendJson(res, 200, {
      kit,
      quota: getRemainingQuota(req),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    sendJson(res, mapped.status, { error: mapped.message });
  }
}

export async function handleShrinkStep(req, res) {
  if (req.method && req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: "Invalid request body." });
    return;
  }

  const taskTitleRaw = body?.taskTitle;
  const currentStepRaw = body?.currentStep;
  const depthRaw = body?.depth;

  if (typeof taskTitleRaw !== "string" || typeof currentStepRaw !== "string") {
    sendJson(res, 400, { error: "Missing task step to shrink." });
    return;
  }

  const taskTitle = taskTitleRaw.trim().slice(0, 120);
  const currentStep = currentStepRaw.trim().slice(0, 320);
  const depth =
    typeof depthRaw === "number" && Number.isFinite(depthRaw)
      ? Math.min(Math.max(1, Math.round(depthRaw)), 5)
      : 1;

  if (!taskTitle || !currentStep) {
    sendJson(res, 400, { error: "Please provide a valid micro-step." });
    return;
  }

  const clientBucket = readBucket(getClientKey(req));
  if (clientBucket.shrinks >= DAILY_SHRINK_LIMIT) {
    sendJson(res, 429, {
      error: "Daily Shrink It limit reached. Start with the step already in front of you!",
    });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    sendJson(res, 503, {
      error: "Gemini API key is not configured yet. Please add GEMINI_API_KEY in your server environment variables.",
    });
    return;
  }

  try {
    const targetSeconds = depth >= 2 ? "10-second" : "15-second";
    const parsed = await runJsonInteraction(ai, "shrink-step", {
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
      typeof parsed?.micro_step === "string" && parsed.micro_step.trim()
        ? parsed.micro_step.trim().slice(0, 220)
        : "";

    if (!nextStep) {
      throw new Error("Invalid micro_step in response");
    }

    clientBucket.shrinks += 1;
    sendJson(res, 200, { micro_step: nextStep });
  } catch (err) {
    const mapped = mapGeminiError(err);
    sendJson(res, mapped.status, { error: mapped.message });
  }
}

export async function handleGenerateObjections(req, res) {
  if (req.method && req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed." });
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: "Invalid request body." });
    return;
  }

  const taskTitleRaw = body?.taskTitle;
  const originalTaskRaw = body?.originalTask;

  if (typeof taskTitleRaw !== "string" || !taskTitleRaw.trim()) {
    sendJson(res, 400, { error: "Missing task title." });
    return;
  }

  const clientBucket = readBucket(getClientKey(req));
  if (clientBucket.shrinks >= DAILY_SHRINK_LIMIT) {
    sendJson(res, 429, {
      error: "Daily quick-helper limit reached. Please try again tomorrow.",
    });
    return;
  }

  const ai = createGeminiClient();
  if (!ai) {
    sendJson(res, 503, {
      error: "Gemini API key is not configured yet. Please add GEMINI_API_KEY in your server environment variables.",
    });
    return;
  }

  const taskTitle = taskTitleRaw.trim().slice(0, 120);
  const originalTask =
    typeof originalTaskRaw === "string" ? originalTaskRaw.trim().slice(0, 500) : taskTitle;

  try {
    const parsed = await runJsonInteraction(ai, "generate-objections", {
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
    sendJson(res, 200, { objections: normalizeObjections(parsed?.objections) });
  } catch (err) {
    const mapped = mapGeminiError(err);
    sendJson(res, mapped.status, { error: mapped.message });
  }
}
