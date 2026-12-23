const TELEGRAM_API = 'https://api.telegram.org/bot';

async function telegramJson(botToken, method, body) {
  const res = await fetch(`${TELEGRAM_API}${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!json.ok) {
    throw new Error(
      `Telegram ${method} failed: ${json.description || JSON.stringify(json)}`
    );
  }
  return json.result;
}

function buildReviewKeyboard(serviceId, isVideo = false) {
  const regenAction = isVideo ? `regen_video:${serviceId}` : `regen:${serviceId}`;
  return {
    inline_keyboard: [
      [
        { text: '✅ Approve & Post', callback_data: `approve:${serviceId}` },
        { text: '🔄 Regenerate', callback_data: regenAction },
      ],
      [{ text: '❌ Skip', callback_data: `skip:${serviceId}` }],
    ],
  };
}

/**
 * Sends a generated advert (photo + caption, or text fallback) to the admin chat
 * with inline approval buttons.
 */
export async function sendPreviewToAdmin({
  botToken,
  adminChatId,
  photoBuffer,
  mimeType,
  caption,
  serviceId,
}) {
  const replyMarkup = buildReviewKeyboard(serviceId);

  if (!photoBuffer) {
    return telegramJson(botToken, 'sendMessage', {
      chat_id: adminChatId,
      text: caption,
      reply_markup: replyMarkup,
    });
  }

  const ext = mimeType?.includes('jpeg') ? 'jpg' : 'png';
  const form = new FormData();
  form.append('chat_id', String(adminChatId));
  form.append(
    'photo',
    new Blob([photoBuffer], { type: mimeType || 'image/png' }),
    `submeans-advert.${ext}`
  );
  form.append('caption', caption.slice(0, 1024));
  form.append('reply_markup', JSON.stringify(replyMarkup));

  const res = await fetch(`${TELEGRAM_API}${botToken}/sendPhoto`, {
    method: 'POST',
    body: form,
  });
  const json = await res.json();
  if (!json.ok) {
    throw new Error(
      `Telegram sendPhoto failed: ${json.description || JSON.stringify(json)}`
    );
  }
  return json.result;
}

/**
 * Posts an approved photo advert to the Submeans Telegram Channel using file_id.
 */
export async function postPhotoToChannel({
  botToken,
  channelId,
  photoFileId,
  caption,
}) {
  return telegramJson(botToken, 'sendPhoto', {
    chat_id: channelId,
    photo: photoFileId,
    caption: (caption || '').slice(0, 1024),
  });
}

/**
 * Sends a generated 9:16 vertical video to the admin chat with inline approval buttons.
 */
export async function sendVideoPreviewToAdmin({
  botToken,
  adminChatId,
  videoBuffer,
  caption,
  serviceId,
}) {
  const replyMarkup = buildReviewKeyboard(serviceId, true);
  const form = new FormData();
  form.append('chat_id', String(adminChatId));
  form.append(
    'video',
    new Blob([videoBuffer], { type: 'video/mp4' }),
    'submeans-reel.mp4'
  );
  form.append('width', '1080');
  form.append('height', '1920');
  form.append('supports_streaming', 'true');
  form.append('caption', caption.slice(0, 1024));
  form.append('reply_markup', JSON.stringify(replyMarkup));

  const res = await fetch(`${TELEGRAM_API}${botToken}/sendVideo`, {
    method: 'POST',
    body: form,
  });
  const json = await res.json();
  if (!json.ok) {
    throw new Error(
      `Telegram sendVideo failed: ${json.description || JSON.stringify(json)}`
    );
  }
  return json.result;
}

/**
 * Posts an approved video advert to the Submeans Telegram Channel using file_id.
 */
export async function postVideoToChannel({
  botToken,
  channelId,
  videoFileId,
  caption,
}) {
  return telegramJson(botToken, 'sendVideo', {
    chat_id: channelId,
    video: videoFileId,
    caption: (caption || '').slice(0, 1024),
  });
}

/**
 * Posts an approved text-only advert to the Submeans Telegram Channel.
 */
export async function postTextToChannel({ botToken, channelId, text }) {
  return telegramJson(botToken, 'sendMessage', {
    chat_id: channelId,
    text,
  });
}

export async function answerCallbackQuery({
  botToken,
  callbackQueryId,
  text,
  showAlert = false,
}) {
  return telegramJson(botToken, 'answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    text,
    show_alert: showAlert,
  });
}

export async function clearInlineKeyboard({ botToken, chatId, messageId }) {
  return telegramJson(botToken, 'editMessageReplyMarkup', {
    chat_id: chatId,
    message_id: messageId,
    reply_markup: { inline_keyboard: [] },
  });
}

export async function sendMessage({ botToken, chatId, text, replyToMessageId }) {
  return telegramJson(botToken, 'sendMessage', {
    chat_id: chatId,
    text,
    ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
  });
}

/**
 * Resolves a Telegram file_id to a temporary HTTPS download URL.
 */
export async function getTelegramFileUrl({ botToken, fileId }) {
  const file = await telegramJson(botToken, 'getFile', { file_id: fileId });
  if (!file?.file_path) {
    throw new Error('Telegram getFile did not return a file_path.');
  }
  return `https://api.telegram.org/file/bot${botToken}/${file.file_path}`;
}
