import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = resolve(__dirname, '..');

/**
 * Loads key=value pairs from .env into process.env if not already set.
 */
export function loadDotEnv() {
  const envPath = resolve(ROOT_DIR, '.env');
  if (!existsSync(envPath)) return;

  const content = readFileSync(envPath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx === -1) continue;

    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

/**
 * Loads the Submeans Brand Brain JSON configuration.
 */
export function loadBrand() {
  const brandPath = resolve(ROOT_DIR, 'brand', 'submeans-brand.json');
  return JSON.parse(readFileSync(brandPath, 'utf8'));
}

/**
 * Reads and validates required environment variables for Phase 1.
 */
export function getEnvConfig() {
  loadDotEnv();

  const required = [
    'GEMINI_API_KEY',
    'TELEGRAM_BOT_TOKEN',
    'TELEGRAM_ADMIN_CHAT_ID',
    'TELEGRAM_CHANNEL_ID',
  ];

  const missing = required.filter((k) => !process.env[k]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}`
    );
  }

  return {
    geminiApiKey: process.env.GEMINI_API_KEY,
    geminiTextModel: process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite',
    geminiImageModel:
      process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-lite-image',
    telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
    telegramAdminChatId: process.env.TELEGRAM_ADMIN_CHAT_ID,
    telegramChannelId: process.env.TELEGRAM_CHANNEL_ID,
    telegramWebhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || '',
  };
}
