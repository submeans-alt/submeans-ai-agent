import { getEnvConfig } from './config.mjs';

const webhookUrl = process.argv[2] || process.env.WEBHOOK_URL;
if (!webhookUrl) {
  console.error(
    'Usage: node src/set-webhook.mjs https://your-app.vercel.app/api/telegram-webhook'
  );
  process.exit(1);
}

const env = getEnvConfig();
const body = {
  url: webhookUrl,
  allowed_updates: ['message', 'callback_query'],
  ...(env.telegramWebhookSecret
    ? { secret_token: env.telegramWebhookSecret }
    : {}),
};

const res = await fetch(
  `https://api.telegram.org/bot${env.telegramBotToken}/setWebhook`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
);
const json = await res.json();
console.log('Telegram setWebhook response:', json);
if (!json.ok) process.exit(1);
