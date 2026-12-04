// ---------------------------------------------------------------------------
// One Gemini API key for every app of this user on this machine.
//
// The key comes from the GEMINI_API_KEY environment variable and from nowhere
// else. The user sets it once for their account (setx GEMINI_API_KEY <key>), so
// every app using this package reads the same key. This package never reaches
// into an operating system key store, and it never writes, prints or logs a key.
//
// The set, clear and adopt functions are kept so apps written against the old
// shared store still run: they store nothing and say so.
//
// Main process / Node only. Apps can say whether a key is set, but should
// never hand the key itself to a renderer or a web page.
// ---------------------------------------------------------------------------

/** What a missing key reads as, in every message of this package. */
export const KEY_NOT_SET = 'not set: set GEMINI_API_KEY';

/** True for strings shaped like a Google API key (letters, digits, "-" and "_"). */
export const isGeminiKey = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w-]{20,200}$/.test(value.trim());

// Placeholders from .env.example files are not keys.
const fromEnv = (): string | null => {
  const value = process.env.GEMINI_API_KEY?.trim();
  return value && isGeminiKey(value) ? value : null;
};

/**
 * The key to use: GEMINI_API_KEY from the environment; null when it is not set
 * (or holds a placeholder). `{ env: false }` skips the environment, so it gives null.
 */
export function getGeminiKey(options: { env?: boolean } = {}): string | null {
  return options.env !== false ? fromEnv() : null;
}

/**
 * Always null: no key is kept anywhere but the environment.
 * @deprecated Use getGeminiKey().
 */
export const storedGeminiKey = (): string | null => null;

export interface GeminiKeyStatus {
  hasKey: boolean;
  /** Where the key in use comes from: the environment, or null when there is none. */
  source: 'env' | null;
  /** Always false: there is no store to save a key into, only GEMINI_API_KEY. */
  storeAvailable: false;
  /** One line for the user, never containing the key: "set by GEMINI_API_KEY" or "not set: set GEMINI_API_KEY". */
  message: string;
}

export function geminiKeyStatus(): GeminiKeyStatus {
  const hasKey = fromEnv() !== null;
  return {
    hasKey,
    source: hasKey ? 'env' : null,
    storeAvailable: false,
    message: hasKey ? 'set by GEMINI_API_KEY' : KEY_NOT_SET,
  };
}

/** What a call to a store function reports: nothing was stored, and why. */
export interface KeyStoreResult {
  stored: false;
  message: string;
}

/**
 * Does nothing: this package keeps no key, and the key passed in is neither
 * kept nor looked at. The result says so; an app should show its message.
 */
export function setGeminiKey(_key?: string): KeyStoreResult {
  return {
    stored: false,
    message: 'Nothing was saved: shop-teacher reads the key from the GEMINI_API_KEY environment variable only. Set that variable instead.',
  };
}

/** Does nothing: there is no saved key to forget. Remove the GEMINI_API_KEY environment variable to stop using a key. */
export function clearGeminiKey(): KeyStoreResult {
  return {
    stored: false,
    message: 'Nothing was removed: there is no saved key. To stop using one, remove the GEMINI_API_KEY environment variable.',
  };
}

/** Does nothing and returns false: an app's old key is not moved anywhere. Set GEMINI_API_KEY instead. */
export const adoptGeminiKey = (_key?: string | null): false => false;
