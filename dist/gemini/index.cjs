"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/gemini/index.ts
var gemini_exports = {};
__export(gemini_exports, {
  DEFAULT_MODELS: () => DEFAULT_MODELS,
  GeminiError: () => GeminiError,
  KEY_NOT_SET: () => KEY_NOT_SET,
  adoptGeminiKey: () => adoptGeminiKey,
  askGemini: () => askGemini,
  clearGeminiKey: () => clearGeminiKey,
  geminiKeyStatus: () => geminiKeyStatus,
  getGeminiKey: () => getGeminiKey,
  isGeminiKey: () => isGeminiKey,
  setGeminiKey: () => setGeminiKey,
  storedGeminiKey: () => storedGeminiKey
});
module.exports = __toCommonJS(gemini_exports);

// src/gemini/keyStore.ts
var KEY_NOT_SET = "not set: set GEMINI_API_KEY";
var isGeminiKey = (value) => typeof value === "string" && /^[\w-]{20,200}$/.test(value.trim());
var fromEnv = () => {
  const value = process.env.GEMINI_API_KEY?.trim();
  return value && isGeminiKey(value) ? value : null;
};
function getGeminiKey(options = {}) {
  return options.env !== false ? fromEnv() : null;
}
var storedGeminiKey = () => null;
function geminiKeyStatus() {
  const hasKey = fromEnv() !== null;
  return {
    hasKey,
    source: hasKey ? "env" : null,
    storeAvailable: false,
    message: hasKey ? "set by GEMINI_API_KEY" : KEY_NOT_SET
  };
}
function setGeminiKey(_key) {
  return {
    stored: false,
    message: "Nothing was saved: shop-teacher reads the key from the GEMINI_API_KEY environment variable only. Set that variable instead."
  };
}
function clearGeminiKey() {
  return {
    stored: false,
    message: "Nothing was removed: there is no saved key. To stop using one, remove the GEMINI_API_KEY environment variable."
  };
}
var adoptGeminiKey = (_key) => false;

// src/gemini/client.ts
var DEFAULT_MODELS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"];
var DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com";
var MAX_PROMPT_CHARS = 4e5;
var GeminiError = class extends Error {
  /** The HTTP status, when the API answered. */
  status;
  /** Every model was rate limited (429); retryAfter says roughly when to try again, in seconds. */
  rateLimited;
  retryAfter;
  constructor(message, details = {}) {
    super(message);
    this.name = "GeminiError";
    this.status = details.status;
    this.rateLimited = details.rateLimited ?? false;
    this.retryAfter = details.retryAfter;
  }
};
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function retryAfterSeconds(error) {
  const info = (error?.details ?? []).find((d) => typeof d?.retryDelay === "string");
  const text = info?.retryDelay ?? String(error?.message ?? "").match(/retry in ([\d.]+)s/i)?.[1];
  const seconds = parseFloat(text ?? "");
  return Number.isFinite(seconds) ? Math.ceil(seconds) : void 0;
}
async function askGemini(prompt, options = {}) {
  const apiKey = options.apiKey ?? getGeminiKey();
  if (!apiKey) throw new GeminiError(`No Gemini API key (${KEY_NOT_SET}).`);
  if (typeof prompt !== "string" || !prompt.trim()) throw new GeminiError("Nothing to ask");
  if (prompt.length > MAX_PROMPT_CHARS) throw new GeminiError("The prompt is too long");
  const models = options.models?.length ? options.models : DEFAULT_MODELS;
  const timeoutMs = options.timeoutMs ?? 6e4;
  const attemptsPerModel = Math.max(1, options.attemptsPerModel ?? 2);
  const budgetMs = options.overallBudgetMs ?? 15e4;
  const accept = options.accept ?? ((text) => text.length > 0);
  const doFetch = options.fetch ?? fetch;
  const base = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  const body = JSON.stringify({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    ...options.tools ? { tools: options.tools } : {},
    generationConfig: {
      temperature: options.temperature ?? 0,
      ...options.json !== false ? { responseMimeType: "application/json" } : {},
      ...options.generationConfig
    }
  });
  const startedAt = Date.now();
  let lastError = null;
  let rateLimits = 0;
  let retryAfter;
  for (const model of models) {
    for (let attempt = 1; attempt <= attemptsPerModel; attempt++) {
      if (Date.now() - startedAt > budgetMs) throw lastError ?? new GeminiError("Gemini did not answer in time");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      let status;
      try {
        const res = await doFetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body,
          signal: controller.signal
        });
        status = res.status;
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
          if (accept(text)) return text;
          lastError = new GeminiError(text ? "Gemini gave an answer that could not be used" : "Gemini gave an empty answer", { status });
          continue;
        }
        const message = data.error?.message || `Gemini error ${res.status}`;
        if (res.status === 400 || res.status === 401 || res.status === 403) throw new GeminiError(message, { status });
        if (res.status === 429) {
          rateLimits++;
          retryAfter = retryAfterSeconds(data.error) ?? retryAfter;
          lastError = new GeminiError(message, { status });
          break;
        }
        lastError = new GeminiError(message, { status });
        if (res.status === 503 && attempt < attemptsPerModel) {
          await sleep(2e3 * attempt);
          continue;
        }
        break;
      } catch (err) {
        if (err instanceof GeminiError) throw err;
        lastError = new GeminiError(err?.name === "AbortError" ? "Gemini did not answer in time" : String(err?.message ?? err), { status });
        break;
      } finally {
        clearTimeout(timer);
      }
    }
  }
  if (rateLimits === models.length) {
    throw new GeminiError("Gemini rate limit reached. Try again in a minute.", { status: 429, rateLimited: true, retryAfter: retryAfter ?? 60 });
  }
  throw lastError ?? new GeminiError("Gemini is not available right now");
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  DEFAULT_MODELS,
  GeminiError,
  KEY_NOT_SET,
  adoptGeminiKey,
  askGemini,
  clearGeminiKey,
  geminiKeyStatus,
  getGeminiKey,
  isGeminiKey,
  setGeminiKey,
  storedGeminiKey
});
