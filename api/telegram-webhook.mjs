import { formatAnalyticsReport, recordEvent } from '../src/analytics.mjs';
import { getEnvConfig, loadBrand } from '../src/config.mjs';
import { runAdvertGeneration } from '../src/generate.mjs';
import {
  crossPostToSocials,
  getConnectedPlatformsStatus,
} from '../src/social.mjs';
import {
  answerCallbackQuery,
  clearInlineKeyboard,
  getTelegramFileUrl,
  postPhotoToChannel,
  postTextToChannel,
  postVideoToChannel,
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
    const video = cq.message?.video;
    let postType = 'text';
    let fileId = null;
    let captionText = cq.message?.caption || cq.message?.text || '';

    if (video?.file_id) {
      postType = 'video';
      fileId = video.file_id;
      await postVideoToChannel({
        botToken: env.telegramBotToken,
        channelId: env.telegramChannelId,
        videoFileId: video.file_id,
        caption: captionText,
      });
    } else if (Array.isArray(photos) && photos.length > 0) {
      postType = 'photo';
      const largestPhoto = photos[photos.length - 1];
      fileId = largestPhoto.file_id;
      await postPhotoToChannel({
        botToken: env.telegramBotToken,
        channelId: env.telegramChannelId,
        photoFileId: largestPhoto.file_id,
        caption: captionText,
      });
    } else if (cq.message?.text) {
      await postTextToChannel({
        botToken: env.telegramBotToken,
        channelId: env.telegramChannelId,
        text: captionText,
      });
    }

    await clearInlineKeyboard({
      botToken: env.telegramBotToken,
      chatId,
      messageId,
    });

    // Cross-post to Phase 3 platforms (Facebook Page & Instagram) if configured
    let socialSummary = '';
    const connected = getConnectedPlatformsStatus();
    if (connected.facebookPage || connected.instagram) {
      let mediaUrl = null;
      if (fileId) {
        mediaUrl = await getTelegramFileUrl({
          botToken: env.telegramBotToken,
          fileId,
        }).catch(() => null);
      }

      const results = await crossPostToSocials({
        type: postType,
        mediaUrl,
        caption: captionText,
      });

      const lines = results
        .filter((r) => r.status !== 'not_configured')
        .map((r) => {
          if (r.status === 'posted') return `• ✅ ${r.platform}: Posted`;
          if (r.status === 'skipped') return `• ⏭️ ${r.platform}: ${r.reason}`;
          return `• ⚠️ ${r.platform}: ${r.reason}`;
        });

      if (lines.length > 0) {
        socialSummary = `\n\nSocial Cross-Posting:\n${lines.join('\n')}`;
      }
    }

    await recordEvent({
      serviceId,
      format: postType === 'video' ? 'video' : 'poster',
      action: 'approved',
    });

    await sendMessage({
      botToken: env.telegramBotToken,
      chatId,
      replyToMessageId: messageId,
      text: `✅ Approved & posted to ${env.telegramChannelId}!${socialSummary}\n\nYou can forward the preview above directly to your WhatsApp Status in 1 tap.`,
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

    await recordEvent({
      serviceId,
      format: 'poster',
      action: 'regenerated',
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

  if (action === 'regen_video') {
    await answerCallbackQuery({
      botToken: env.telegramBotToken,
      callbackQueryId: cq.id,
      text: 'Triggering fresh video...',
    });

    await clearInlineKeyboard({
      botToken: env.telegramBotToken,
      chatId,
      messageId,
    });

    await recordEvent({
      serviceId,
      format: 'video',
      action: 'regenerated',
    });

    await triggerVideoWorkflowOrExplain(env, chatId, serviceId);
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

    await recordEvent({
      serviceId,
      format: cq.message?.video ? 'video' : 'poster',
      action: 'skipped',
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
  } else if (text.startsWith('/video')) {
    const [, serviceArg = 'auto'] = text.split(/\s+/);
    await triggerVideoWorkflowOrExplain(env, chatId, serviceArg);
  } else if (text === '/stats') {
    const brand = loadBrand();
    const report = await formatAnalyticsReport(brand);
    await sendMessage({
      botToken: env.telegramBotToken,
      chatId,
      text: report,
    });
  } else if (text === '/status') {
    const s = getConnectedPlatformsStatus();
    await sendMessage({
      botToken: env.telegramBotToken,
      chatId,
      text:
        '📡 Connected Platforms:\n' +
        `• Telegram (${env.telegramChannelId}): ${s.telegram ? '✅ Connected' : '❌ Not set'}\n` +
        `• Facebook Page: ${s.facebookPage ? '✅ Connected' : '⚪ Not configured yet'}\n` +
        `• Instagram Business: ${s.instagram ? '✅ Connected' : '⚪ Not configured yet'}\n` +
        '• WhatsApp Status: 📱 1-tap forward from Telegram',
    });
  } else if (text === '/start' || text === '/help') {
    await sendMessage({
      botToken: env.telegramBotToken,
      chatId,
      text:
        '👋 Submeans Marketing Bot is ready!\n\n' +
        'Commands:\n' +
        '• /generate — Create today’s poster advert\n' +
        '• /generate data — Poster for a service (data, airtime, cable, electricity, exam)\n' +
        '• /video — Create a 9:16 vertical video (Reels / TikTok / Status)\n' +
        '• /stats — View marketing analytics & top service\n' +
        '• /status — Check connected social platforms',
    });
  }
}

async function triggerVideoWorkflowOrExplain(env, chatId, serviceId) {
  const ghToken = process.env.GITHUB_TOKEN;
  const ghRepo = process.env.GITHUB_REPO || 'submeans-alt/submeans-ai-agent';

  if (!ghToken) {
    await sendMessage({
      botToken: env.telegramBotToken,
      chatId,
      text:
        '🎬 Video rendering uses FFmpeg in GitHub Actions!\n\n' +
        'Run it anytime from GitHub → Actions → Daily Submeans Video → Run workflow (or wait for the 6:00 PM WAT daily schedule).',
    });
    return;
  }

  const res = await fetch(
    `https://api.github.com/repos/${ghRepo}/actions/workflows/daily-video.yml/dispatches`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${ghToken}`,
        'User-Agent': 'submeans-ai-agent',
      },
      body: JSON.stringify({
        ref: 'main',
        inputs: { service: serviceId || 'auto' },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`GitHub Actions trigger failed [${res.status}]: ${errText}`);
  }

  await sendMessage({
    botToken: env.telegramBotToken,
    chatId,
    text: `🎬 Generating 9:16 Submeans video (${serviceId}) in GitHub Actions! It will arrive here in ~1 minute.`,
  });
}
