const META_GRAPH_BASE = 'https://graph.facebook.com/v21.0';

async function metaPost(path, params) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) {
      body.append(k, String(v));
    }
  }

  const res = await fetch(`${META_GRAPH_BASE}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  const json = await res.json();
  if (!res.ok || json.error) {
    throw new Error(
      `Meta Graph API (${path}) failed: ${
        json.error?.message || JSON.stringify(json)
      }`
    );
  }
  return json;
}

async function metaGet(path, params) {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`${META_GRAPH_BASE}/${path}?${qs}`);
  const json = await res.json();
  if (!res.ok || json.error) {
    throw new Error(
      `Meta Graph API GET (${path}) failed: ${
        json.error?.message || JSON.stringify(json)
      }`
    );
  }
  return json;
}

/**
 * Waits for an Instagram media container (especially Reels) to finish processing.
 */
async function waitForInstagramContainer(
  containerId,
  accessToken,
  maxAttempts = 12
) {
  for (let i = 0; i < maxAttempts; i++) {
    const status = await metaGet(containerId, {
      fields: 'status_code',
      access_token: accessToken,
    });
    if (status.status_code === 'FINISHED') return;
    if (status.status_code === 'ERROR' || status.status_code === 'EXPIRED') {
      throw new Error(
        `Instagram container failed with status: ${status.status_code}`
      );
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error('Instagram media container timed out while processing.');
}

/**
 * Publishes an approved post (photo, video, or text) to Facebook Page if configured.
 */
export async function publishToFacebookPage({
  pageId,
  accessToken,
  type,
  mediaUrl,
  caption,
}) {
  if (!pageId || !accessToken) {
    return { platform: 'Facebook Page', status: 'not_configured' };
  }

  if (type === 'photo' && mediaUrl) {
    const res = await metaPost(`${pageId}/photos`, {
      url: mediaUrl,
      caption: caption || '',
      access_token: accessToken,
    });
    return { platform: 'Facebook Page', status: 'posted', id: res.post_id || res.id };
  }

  if (type === 'video' && mediaUrl) {
    const res = await metaPost(`${pageId}/videos`, {
      file_url: mediaUrl,
      description: caption || '',
      access_token: accessToken,
    });
    return { platform: 'Facebook Page', status: 'posted', id: res.id };
  }

  const res = await metaPost(`${pageId}/feed`, {
    message: caption || '',
    access_token: accessToken,
  });
  return { platform: 'Facebook Page', status: 'posted', id: res.id };
}

/**
 * Publishes an approved photo or 9:16 Reel to Instagram Business if configured.
 */
export async function publishToInstagram({
  igAccountId,
  accessToken,
  type,
  mediaUrl,
  caption,
}) {
  if (!igAccountId || !accessToken) {
    return { platform: 'Instagram', status: 'not_configured' };
  }

  if (!mediaUrl || (type !== 'photo' && type !== 'video')) {
    return {
      platform: 'Instagram',
      status: 'skipped',
      reason: 'Instagram requires an image or video.',
    };
  }

  const containerParams =
    type === 'video'
      ? {
          media_type: 'REELS',
          video_url: mediaUrl,
          caption: caption || '',
          share_to_feed: 'true',
          access_token: accessToken,
        }
      : {
          image_url: mediaUrl,
          caption: caption || '',
          access_token: accessToken,
        };

  const container = await metaPost(`${igAccountId}/media`, containerParams);
  await waitForInstagramContainer(container.id, accessToken);

  const published = await metaPost(`${igAccountId}/media_publish`, {
    creation_id: container.id,
    access_token: accessToken,
  });

  return { platform: 'Instagram', status: 'posted', id: published.id };
}

/**
 * Cross-posts an approved advert to all configured Phase 3 social platforms.
 */
export async function crossPostToSocials({ type, mediaUrl, caption }) {
  const pageId = process.env.META_PAGE_ID || '';
  const pageToken = process.env.META_PAGE_ACCESS_TOKEN || '';
  const igAccountId = process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID || '';

  const tasks = [
    publishToFacebookPage({
      pageId,
      accessToken: pageToken,
      type,
      mediaUrl,
      caption,
    }).catch((err) => ({
      platform: 'Facebook Page',
      status: 'error',
      reason: err.message,
    })),
    publishToInstagram({
      igAccountId,
      accessToken: pageToken,
      type,
      mediaUrl,
      caption,
    }).catch((err) => ({
      platform: 'Instagram',
      status: 'error',
      reason: err.message,
    })),
  ];

  return Promise.all(tasks);
}

/**
 * Returns connection status for Phase 1-3 platforms.
 */
export function getConnectedPlatformsStatus() {
  return {
    telegram: Boolean(
      process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHANNEL_ID
    ),
    facebookPage: Boolean(
      process.env.META_PAGE_ID && process.env.META_PAGE_ACCESS_TOKEN
    ),
    instagram: Boolean(
      process.env.INSTAGRAM_BUSINESS_ACCOUNT_ID &&
        process.env.META_PAGE_ACCESS_TOKEN
    ),
  };
}
