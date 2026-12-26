import { pathToFileURL } from 'node:url';
import { recordEvent, selectSmartService } from './analytics.mjs';
import { getEnvConfig, loadBrand } from './config.mjs';
import { generateAdvertCopy, generateAdvertImage } from './gemini.mjs';
import { renderBrandedPoster } from './poster.mjs';
import { sendPreviewToAdmin } from './telegram.mjs';

export function getDayOfYear() {
  const now = new Date();
  const start = new Date(now.getFullYear(), 0, 0);
  return Math.floor((now - start) / 86_400_000);
}

/**
 * Picks a service by explicit ID, or rotates daily across brand.services.
 */
export function selectService(brand, requestedServiceId) {
  if (requestedServiceId && requestedServiceId !== 'auto') {
    const found = brand.services.find((s) => s.id === requestedServiceId);
    if (!found) {
      throw new Error(
        `Unknown service "${requestedServiceId}". Valid IDs: ${brand.services
          .map((s) => s.id)
          .join(', ')}`
      );
    }
    return { service: found, dayIndex: getDayOfYear() };
  }

  const dayIndex = getDayOfYear();
  const service = brand.services[dayIndex % brand.services.length];
  return { service, dayIndex };
}

/**
 * Generates a complete Submeans advert (copy + poster image) and sends it
 * to the admin's private Telegram chat for approval.
 */
export async function runAdvertGeneration(requestedServiceId) {
  const env = getEnvConfig();
  const brand = loadBrand();
  const dayIndex = getDayOfYear();
  const service = await selectSmartService(
    brand,
    requestedServiceId,
    dayIndex
  );

  console.log(`Generating advert for service: ${service.name} (${service.id})`);

  const copy = await generateAdvertCopy({
    apiKey: env.geminiApiKey,
    model: env.geminiTextModel,
    brand,
    service,
    dayIndex,
  });

  let image = null;
  if (process.env.GEMINI_ENABLE_IMAGE === 'true') {
    try {
      image = await generateAdvertImage({
        apiKey: env.geminiApiKey,
        model: env.geminiImageModel,
        brand,
        headline: copy.headline,
        subtext: copy.subtext,
        subjectGender: copy.subjectGender,
        aspectRatio: '1:1',
      });
    } catch (err) {
      console.warn(
        `Gemini image generation failed, falling back to branded poster: ${err.message}`
      );
    }
  }

  const outfitIndex = dayIndex + Math.floor(Math.random() * 60);
  if (!image) {
    image = renderBrandedPoster({
      brand,
      service,
      headline: copy.headline,
      subtext: copy.subtext,
      dayIndex: outfitIndex,
    });
  }

  const result = await sendPreviewToAdmin({
    botToken: env.telegramBotToken,
    adminChatId: env.telegramAdminChatId,
    photoBuffer: image?.buffer || null,
    mimeType: image?.mimeType || null,
    caption: copy.caption,
    serviceId: service.id,
  });

  await recordEvent({
    serviceId: service.id,
    format: 'poster',
    action: 'generated',
  });

  console.log(
    `Preview sent to admin chat ${env.telegramAdminChatId} (message_id: ${result.message_id})`
  );
  return { service, copy, hasImage: Boolean(image), messageId: result.message_id };
}

// CLI execution
const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const argService = process.argv
    .find((a) => a.startsWith('--service='))
    ?.split('=')[1];
  const serviceId = argService || process.env.SERVICE_ID || 'auto';

  runAdvertGeneration(serviceId).catch((err) => {
    console.error('Generation failed:', err);
    process.exit(1);
  });
}
