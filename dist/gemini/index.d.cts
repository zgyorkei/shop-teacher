/** What a missing key reads as, in every message of this package. */
declare const KEY_NOT_SET = "not set: set GEMINI_API_KEY";
/** True for strings shaped like a Google API key (letters, digits, "-" and "_"). */
declare const isGeminiKey: (value: unknown) => value is string;
/**
 * The key to use: GEMINI_API_KEY from the environment; null when it is not set
 * (or holds a placeholder). `{ env: false }` skips the environment, so it gives null.
 */
declare function getGeminiKey(options?: {
    env?: boolean;
}): string | null;
/**
 * Always null: no key is kept anywhere but the environment.
 * @deprecated Use getGeminiKey().
 */
declare const storedGeminiKey: () => string | null;
interface GeminiKeyStatus {
    hasKey: boolean;
    /** Where the key in use comes from: the environment, or null when there is none. */
    source: 'env' | null;
    /** Always false: there is no store to save a key into, only GEMINI_API_KEY. */
    storeAvailable: false;
    /** One line for the user, never containing the key: "set by GEMINI_API_KEY" or "not set: set GEMINI_API_KEY". */
    message: string;
}
declare function geminiKeyStatus(): GeminiKeyStatus;
/** What a call to a store function reports: nothing was stored, and why. */
interface KeyStoreResult {
    stored: false;
    message: string;
}
/**
 * Does nothing: this package keeps no key, and the key passed in is neither
 * kept nor looked at. The result says so; an app should show its message.
 */
declare function setGeminiKey(_key?: string): KeyStoreResult;
/** Does nothing: there is no saved key to forget. Remove the GEMINI_API_KEY environment variable to stop using a key. */
declare function clearGeminiKey(): KeyStoreResult;
/** Does nothing and returns false: an app's old key is not moved anywhere. Set GEMINI_API_KEY instead. */
declare const adoptGeminiKey: (_key?: string | null) => false;

/** Cheapest and fastest first. */
declare const DEFAULT_MODELS: string[];
interface AskOptions {
    /** Defaults to getGeminiKey(): GEMINI_API_KEY from the environment. */
    apiKey?: string;
    models?: string[];
    /** Ask for a JSON answer (responseMimeType application/json). Default true. */
    json?: boolean;
    /** Default 0, for repeatable answers. */
    temperature?: number;
    /** Passed through, e.g. [{ googleSearch: {} }]. */
    tools?: unknown[];
    /** Merged into generationConfig. */
    generationConfig?: Record<string, unknown>;
    /** Per request. Default 60 s. */
    timeoutMs?: number;
    /** Tries per model (503s and unacceptable answers). Default 2. */
    attemptsPerModel?: number;
    /** Ceiling on the whole walk through the models. Default 150 s. */
    overallBudgetMs?: number;
    /** Return false to reject an answer and try again or move on, e.g. hasJsonObject. */
    accept?: (text: string) => boolean;
    baseUrl?: string;
    /** For tests. */
    fetch?: typeof fetch;
}
declare class GeminiError extends Error {
    /** The HTTP status, when the API answered. */
    readonly status?: number;
    /** Every model was rate limited (429); retryAfter says roughly when to try again, in seconds. */
    readonly rateLimited: boolean;
    readonly retryAfter?: number;
    constructor(message: string, details?: {
        status?: number;
        rateLimited?: boolean;
        retryAfter?: number;
    });
}
/** Asks Gemini and resolves with the answer's text. */
declare function askGemini(prompt: string, options?: AskOptions): Promise<string>;

export { DEFAULT_MODELS, GeminiError, KEY_NOT_SET, adoptGeminiKey, askGemini, clearGeminiKey, geminiKeyStatus, getGeminiKey, isGeminiKey, setGeminiKey, storedGeminiKey };
export type { AskOptions, GeminiKeyStatus, KeyStoreResult };
