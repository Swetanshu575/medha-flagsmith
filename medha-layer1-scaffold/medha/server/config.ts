import 'dotenv/config';
import path from 'node:path';

export const config = {
  port: Number(process.env.PORT || 3000),
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  liveModel: process.env.GEMINI_LIVE_MODEL || 'gemini-3.1-flash-live-preview',
  textModel: process.env.GEMINI_TEXT_MODEL || 'gemini-2.5-flash',
  voiceName: process.env.GEMINI_VOICE || 'Zephyr',
  dataDir: path.join(process.cwd(), 'data'),
};

/** True once a real key has been pasted into .env */
export function hasKey(): boolean {
  return config.geminiApiKey.length > 0 && !/paste|your_|my_gemini/i.test(config.geminiApiKey);
}

export const KEY_MISSING_MESSAGE =
  'Gemini API key is missing. Copy .env.example to .env, paste your key after GEMINI_API_KEY=, and restart the server.';
