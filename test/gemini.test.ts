import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adoptGeminiKey,
  askGemini,
  clearGeminiKey,
  geminiKeyStatus,
  getGeminiKey,
  GeminiError,
  KEY_NOT_SET,
  setGeminiKey,
  storedGeminiKey,
} from '../src/gemini/index.ts';

const KEY = 'fake-test-key-0123456789abcdef';

/** Runs with GEMINI_API_KEY stubbed to `value` (or unset for undefined), then puts back the real one. */
function withEnv<T>(value: string | undefined, run: () => T): T {
  const saved = process.env.GEMINI_API_KEY;
  if (value === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = value;
  try {
    return run();
  } finally {
    if (saved === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = saved;
  }
}

test('the key comes from GEMINI_API_KEY and nowhere else', () => {
  withEnv(KEY, () => {
    assert.equal(getGeminiKey(), KEY);
    assert.deepEqual(geminiKeyStatus(), { hasKey: true, source: 'env', storeAvailable: false, message: 'set by GEMINI_API_KEY' });
  });
  withEnv(`  ${KEY}\n`, () => assert.equal(getGeminiKey(), KEY, 'trimmed'));
});

test('a missing key reads as "not set: set GEMINI_API_KEY"', () => {
  withEnv(undefined, () => {
    assert.equal(getGeminiKey(), null);
    assert.deepEqual(geminiKeyStatus(), { hasKey: false, source: null, storeAvailable: false, message: 'not set: set GEMINI_API_KEY' });
    assert.equal(KEY_NOT_SET, 'not set: set GEMINI_API_KEY');
  });
  withEnv('   ', () => assert.equal(getGeminiKey(), null, 'blank'));
});

test('placeholders from .env.example files are not keys', () => {
  withEnv('MY GEMINI API KEY', () => {
    assert.equal(getGeminiKey(), null);
    assert.equal(geminiKeyStatus().hasKey, false);
  });
  withEnv('your-key-here', () => assert.equal(getGeminiKey(), null, 'too short'));
});

test('{ env: false } skips the environment, and there is nothing else to read', () =>
  withEnv(KEY, () => assert.equal(getGeminiKey({ env: false }), null)));

test('store calls are no-ops that say so, and never touch the key in use', () =>
  withEnv(KEY, () => {
    const set = setGeminiKey('fake-other-key-0123456789abcdef');
    assert.equal(set.stored, false);
    assert.match(set.message, /GEMINI_API_KEY/);
    assert.ok(!set.message.includes('fake-other-key'), 'the message never carries a key');

    const cleared = clearGeminiKey();
    assert.equal(cleared.stored, false);
    assert.match(cleared.message, /GEMINI_API_KEY/);

    assert.equal(adoptGeminiKey('fake-other-key-0123456789abcdef'), false, 'an app key is not moved anywhere');
    assert.equal(storedGeminiKey(), null);
    assert.equal(getGeminiKey(), KEY, 'the environment key is as it was');
  }));

test('with no variable set, a store call leaves it unset', () =>
  withEnv(undefined, () => {
    setGeminiKey(KEY);
    assert.equal(adoptGeminiKey(KEY), false);
    assert.equal(getGeminiKey(), null);
    assert.equal(geminiKeyStatus().hasKey, false);
    assert.equal(process.env.GEMINI_API_KEY, undefined, 'the process environment is not written either');
  }));

// ---------------------------------------------------------------------------
// The client
// ---------------------------------------------------------------------------

type Reply = { status: number; body: unknown };
const answer = (text: string): Reply => ({ status: 200, body: { candidates: [{ content: { parts: [{ text }] } }] } });
const failure = (status: number, message: string, details?: unknown[]): Reply => ({ status, body: { error: { message, details } } });

/** A fetch that plays back replies in order and records which model each request asked. */
function fakeFetch(replies: Reply[]) {
  const models: string[] = [];
  const bodies: any[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    models.push(decodeURIComponent(String(url).match(/models\/([^:]+):/)![1]));
    bodies.push(JSON.parse(String(init.body)));
    assert.equal((init.headers as Record<string, string>)['x-goog-api-key'], KEY);
    const reply = replies.shift() ?? failure(500, 'no more replies');
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  }) as unknown as typeof fetch;
  return { fn, models, bodies };
}

const fast = { apiKey: KEY, models: ['m1', 'm2', 'm3'] };

test('the client asks for JSON at temperature 0 and returns the text', async () => {
  const f = fakeFetch([answer('{"ok":true}')]);
  assert.equal(await askGemini('hi', { ...fast, fetch: f.fn }), '{"ok":true}');
  assert.deepEqual(f.bodies[0].generationConfig, { temperature: 0, responseMimeType: 'application/json' });
  assert.equal(f.bodies[0].contents[0].parts[0].text, 'hi');

  const g = fakeFetch([answer('plain')]);
  await askGemini('hi', { ...fast, fetch: g.fn, json: false, tools: [{ googleSearch: {} }] });
  assert.deepEqual(g.bodies[0].tools, [{ googleSearch: {} }]);
  assert.equal(g.bodies[0].generationConfig.responseMimeType, undefined);
});

test('a rate-limited model hands over to the next', async () => {
  const f = fakeFetch([failure(429, 'quota'), answer('{"ok":true}')]);
  assert.equal(await askGemini('hi', { ...fast, fetch: f.fn }), '{"ok":true}');
  assert.deepEqual(f.models, ['m1', 'm2']);
});

test('when every model is rate limited, the error says so and when to retry', async () => {
  const f = fakeFetch([failure(429, 'quota', [{ retryDelay: '37s' }]), failure(429, 'Please retry in 12.5s'), failure(429, 'quota')]);
  await assert.rejects(askGemini('hi', { ...fast, fetch: f.fn }), (err: GeminiError) => {
    assert.equal(err.rateLimited, true);
    assert.equal(err.retryAfter, 13);
    return true;
  });
});

test('a rejected key stops at once; no other model would help', async () => {
  const f = fakeFetch([failure(400, 'API key not valid')]);
  await assert.rejects(askGemini('hi', { ...fast, fetch: f.fn }), /API key not valid/);
  assert.deepEqual(f.models, ['m1']);
});

test('unusable answers are retried on the same model, then the next', async () => {
  const f = fakeFetch([answer('sorry'), answer('still sorry'), answer('{"a":1}')]);
  const text = await askGemini('hi', { ...fast, fetch: f.fn, accept: (t) => t.startsWith('{') });
  assert.equal(text, '{"a":1}');
  assert.deepEqual(f.models, ['m1', 'm1', 'm2']);
});

test('no key, no request, and the error says how to set one', async () => {
  const saved = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await assert.rejects(askGemini('hi', { models: ['m1'] }), /No Gemini API key \(not set: set GEMINI_API_KEY\)/);
  } finally {
    if (saved !== undefined) process.env.GEMINI_API_KEY = saved;
  }
});

test('with GEMINI_API_KEY set, the client uses it', async () => {
  const f = fakeFetch([answer('{"ok":true}')]);
  const saved = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = KEY;
  try {
    assert.equal(await askGemini('hi', { models: ['m1'], fetch: f.fn }), '{"ok":true}');
  } finally {
    if (saved === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = saved;
  }
});
