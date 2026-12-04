// `shop-teacher key <status|set|clear|test>`: the Gemini key that every app
// using this package shares. The key comes from the GEMINI_API_KEY environment
// variable only; set and clear store nothing and say so.

import { askGemini, clearGeminiKey, geminiKeyStatus, setGeminiKey } from './gemini/index.js';

const USAGE = `Usage: shop-teacher key <command>

  status   Says whether GEMINI_API_KEY is set
  set      Stores nothing: tells you how to set GEMINI_API_KEY
  clear    Stores nothing: tells you how to stop using a key
  test     Sends a tiny request to Gemini with the key in use`;

const SET_HELP = `Set the key in the environment, once, for your account (in a terminal):

  setx GEMINI_API_KEY <your key>

Then open a new terminal and restart the apps, so they see it.`;

async function main(args: string[]): Promise<number> {
  const [group, command] = args;
  if (group !== 'key' || !command) {
    console.log(USAGE);
    return group ? 1 : 0;
  }
  switch (command) {
    case 'status': {
      const status = geminiKeyStatus();
      console.log(`Gemini key: ${status.message}`);
      return 0;
    }
    case 'set':
      // The key is not read, from the terminal or from stdin: nothing here keeps it.
      console.log(setGeminiKey().message);
      console.log(SET_HELP);
      return 1;
    case 'clear':
      console.log(clearGeminiKey().message);
      return 0;
    case 'test': {
      const text = await askGemini('Reply with the JSON object {"ok": true} and nothing else.', { timeoutMs: 20_000 });
      console.log(`Gemini answered: ${text.trim().slice(0, 80)}`);
      return 0;
    }
    default:
      console.log(USAGE);
      return 1;
  }
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err) => {
    console.error(err?.message ?? err);
    process.exit(1);
  }
);
