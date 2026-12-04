// Node only: the shared Gemini key (from GEMINI_API_KEY) and the Gemini client.
export {
  getGeminiKey,
  storedGeminiKey,
  setGeminiKey,
  clearGeminiKey,
  adoptGeminiKey,
  geminiKeyStatus,
  isGeminiKey,
  KEY_NOT_SET,
  type GeminiKeyStatus,
  type KeyStoreResult,
} from './keyStore.js';
export { askGemini, GeminiError, DEFAULT_MODELS, type AskOptions } from './client.js';
