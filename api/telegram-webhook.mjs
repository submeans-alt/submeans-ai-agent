import { getEnvConfig } from '../src/config.mjs';
import { runAdvertGeneration } from '../src/generate.mjs';
import {
  answerCallbackQuery,
  clearInlineKeyboard,
  postPhotoToChannel,
  postTextToChannel,
  sendMessage,
} from '../src/telegram.mjs';

/**
 * Vercel Serverless Function for handling Telegram bot updates (button taps & commands).
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(200).json({ ok: true, service: 'submeans-ai-agent' });
  }

  let env;
  try {
    env = getEnvConfig();
  } catch (err) {
    console.error('Configuration error:', err.message);
    return res.status(500).json({ ok: false, error: 'Server misconfigured' });
  }

  if (env.telegramWebhookSecret) {
    const token = req.headers['x-telegram-bot-api-secret-token'];
    if (token !== env.telegramWebhookSecret) {
      return res.status(401).json({ ok: false, error: 'Unauthorized' });
    }
  }

  const update = req.body || {};

  try {
    if (update.callback_query) {
      await handleCallbackQuery(env, update.callback_query);
    } else if (update.message?.text) {
      await handleAdminCommand(env, update.message);
    }
  } catch (err) {
    console.error('Webhook processing error:', err);
    const chatId =
      update.callback_query?.message?.chat?.id || update.message?.chat?.id;
    if (chatId && String(chatId) === String(env.telegramAdminChatId)) {
      await sendMessage({
        botToken: env.telegramBotToken,
        chatId,
        text: `⚠️ Error: ${err.message}`,
      }).catch(() => {});
    }
  }

  // Always return 200 to Telegram so it doesn't retry endlessly
  return res.status(200).json({ ok: true });
}

async function handleCallbackQuery(env, cq) {
  const chatId = cq.message?.chat?.id;
  const messageId = cq.message?.message_id;

  if (String(chatId) !== String(env.telegramAdminChatId)) {
    await answerCallbackQuery({
      botToken: env.telegramBotToken,
      callbackQueryId: cq.id,
      text: 'Unauthorized.',
      showAlert: true,
    });
    return;
  }

  const [action, serviceId = 'auto'] = String(cq.data || '').split(':');

  if (action === 'approve') {
    await answerCallbackQuery({
      botToken: env.telegramBotToken,
      callbackQueryId: cq.id,
      text: 'Posting to Submeans channel...',
    });

    const photos = cq.message?.photo;
    if (Array.isArray(photos) && photos.length > 0) {
      const largestPhoto = photos[photos.length - 1];
      await postPhotoToChannel({
        botToken: env.telegramBotToken,
        channelId: env.telegramChannelId,
        photoFileId: largestPhoto.file_id,
        caption: cq.message.caption || '',
      });
    } else if (cq.message?.text) {
      await postTextToChannel({
        botToken: env.telegramBotToken,
        channelId: env.telegramChannelId,
        text: cq.message.text,
      });
    }

    await clearInlineKeyboard({
      botToken: env.telegramBotToken,
      chatId,
      messageId,
    });

    await sendMessage({
      botToken: env.telegramBotToken,
      chatId,
      replyToMessageId: messageId,
      text: `✅ Approved & posted to ${env.telegramChannelId}!\n\nYou can forward the preview above directly to your WhatsApp Status in 1 tap.`,
    });
    return;
  }

  if (action === 'regen') {
    await answerCallbackQuery({
      botToken: env.telegramBotToken,
      callbackQueryId: cq.id,
      text: 'Generating a fresh advert...',
    });

    await clearInlineKeyboard({
      botToken: env.telegramBotToken,
      chatId,
      messageId,
    });

    await sendMessage({
      botToken: env.telegramBotToken,
      chatId,
      replyToMessageId: messageId,
      text: '🔄 Regenerating a fresh advert...',
    });

    await runAdvertGeneration(serviceId);
    return;
  }

  if (action === 'skip') {
    await answerCallbackQuery({
      botToken: env.telegramBotToken,
      callbackQueryId: cq.id,
      text: 'Skipped.',
    });

    await clearInlineKeyboard({
      botToken: env.telegramBotToken,
      chatId,
      messageId,
    });

    await sendMessage({
      botToken: env.telegramBotToken,
      chatId,
      replyToMessageId: messageId,
      text: '⏭️ Skipped this advert.',
    });
  }
}

async function handleAdminCommand(env, message) {
  const chatId = message.chat?.id;
  if (String(chatId) !== String(env.telegramAdminChatId)) return;

  const text = message.text.trim();
  if (text.startsWith('/generate')) {
    const [, serviceArg = 'auto'] = text.split(/\s+/);
    await sendMessage({
      botToken: env.telegramBotToken,
      chatId,
      text: `⚡ Generating Submeans advert (${serviceArg})...`,
    });
    await runAdvertGeneration(serviceArg);
  } else if (text === '/start' || text === '/help') {
    await sendMessage({
      botToken: env.telegramBotToken,
      chatId,
      text:
        '👋 Submeans Marketing Bot is ready!\n\n' +
        'Commands:\n' +
        '• /generate — Create today’s advert\n' +
        '• /generate data — Create a Data advert (or: airtime, cable, electricity, exam)',
    });
  }
}
