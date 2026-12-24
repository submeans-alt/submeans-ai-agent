const ANALYTICS_BRANCH = 'analytics';
const STATS_PATH = 'stats.json';

function getGitHubConfig() {
  return {
    token: process.env.GITHUB_TOKEN || '',
    repo: process.env.GITHUB_REPO || 'submeans-alt/submeans-ai-agent',
  };
}

function createEmptyStats() {
  return {
    updatedAt: null,
    totals: {
      generated: 0,
      approved: 0,
      regenerated: 0,
      skipped: 0,
      posters: 0,
      videos: 0,
    },
    services: {},
    recent: [],
  };
}

async function githubRequest(url, options = {}) {
  const { token } = getGitHubConfig();
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'submeans-ai-agent',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };
  return fetch(url, { ...options, headers });
}

async function ensureAnalyticsBranchExists() {
  const { token, repo } = getGitHubConfig();
  if (!token) return false;

  const branchRes = await githubRequest(
    `https://api.github.com/repos/${repo}/git/ref/heads/${ANALYTICS_BRANCH}`
  );
  if (branchRes.ok) return true;

  const mainRes = await githubRequest(
    `https://api.github.com/repos/${repo}/git/ref/heads/main`
  );
  if (!mainRes.ok) return false;
  const mainData = await mainRes.json();
  const sha = mainData?.object?.sha;
  if (!sha) return false;

  const createRes = await githubRequest(
    `https://api.github.com/repos/${repo}/git/refs`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ref: `refs/heads/${ANALYTICS_BRANCH}`,
        sha,
      }),
    }
  );
  return createRes.ok;
}

/**
 * Fetches stats.json + its GitHub blob sha from the analytics branch.
 */
export async function fetchStats() {
  const { repo } = getGitHubConfig();
  const res = await githubRequest(
    `https://api.github.com/repos/${repo}/contents/${STATS_PATH}?ref=${ANALYTICS_BRANCH}`
  );
  if (!res.ok) {
    return { stats: createEmptyStats(), sha: null };
  }
  const data = await res.json();
  const decoded = Buffer.from(data.content || '', 'base64').toString('utf8');
  try {
    return { stats: JSON.parse(decoded), sha: data.sha };
  } catch {
    return { stats: createEmptyStats(), sha: data.sha };
  }
}

/**
 * Records an advert event (generated | approved | regenerated | skipped).
 * Never throws so analytics never blocks posting.
 */
export async function recordEvent({ serviceId, format = 'poster', action }) {
  try {
    const { token, repo } = getGitHubConfig();
    if (!token || !serviceId || serviceId === 'auto') return;

    const ready = await ensureAnalyticsBranchExists();
    if (!ready) return;

    const { stats, sha } = await fetchStats();

    if (!stats.services[serviceId]) {
      stats.services[serviceId] = {
        generated: 0,
        approved: 0,
        regenerated: 0,
        skipped: 0,
      };
    }

    if (action === 'generated') {
      stats.totals.generated += 1;
      stats.services[serviceId].generated += 1;
      if (format === 'video') stats.totals.videos += 1;
      else stats.totals.posters += 1;
    } else if (action === 'approved') {
      stats.totals.approved += 1;
      stats.services[serviceId].approved += 1;
    } else if (action === 'regenerated') {
      stats.totals.regenerated += 1;
      stats.services[serviceId].regenerated += 1;
    } else if (action === 'skipped') {
      stats.totals.skipped += 1;
      stats.services[serviceId].skipped += 1;
    }

    stats.updatedAt = new Date().toISOString();
    stats.recent = [
      { at: stats.updatedAt, serviceId, format, action },
      ...(stats.recent || []),
    ].slice(0, 20);

    const content = Buffer.from(
      JSON.stringify(stats, null, 2) + '\n',
      'utf8'
    ).toString('base64');

    await githubRequest(
      `https://api.github.com/repos/${repo}/contents/${STATS_PATH}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `analytics: ${action} ${serviceId} (${format})`,
          content,
          branch: ANALYTICS_BRANCH,
          ...(sha ? { sha } : {}),
        }),
      }
    );
  } catch (err) {
    console.warn('Analytics recordEvent skipped:', err.message);
  }
}

/**
 * Picks a service using daily rotation + gentle weighting toward high-approval services
 * when enough analytics history exists.
 */
export async function selectSmartService(brand, requestedServiceId, dayIndex) {
  if (requestedServiceId && requestedServiceId !== 'auto') {
    const found = brand.services.find((s) => s.id === requestedServiceId);
    if (!found) {
      throw new Error(
        `Unknown service "${requestedServiceId}". Valid IDs: ${brand.services
          .map((s) => s.id)
          .join(', ')}`
      );
    }
    return found;
  }

  try {
    const { stats } = await fetchStats();
    if (stats.totals.approved >= 5) {
      // Build a weighted pool: base 2 slots per service + up to 2 bonus slots by approval rate
      const pool = [];
      for (const svc of brand.services) {
        const s = stats.services[svc.id];
        const reviews = s ? s.approved + s.regenerated + s.skipped : 0;
        const rate = reviews > 0 ? s.approved / reviews : 0.5;
        const weight = 2 + Math.round(rate * 2);
        for (let i = 0; i < weight; i++) pool.push(svc);
      }
      return pool[dayIndex % pool.length];
    }
  } catch {
    // Fall back to simple round-robin
  }

  return brand.services[dayIndex % brand.services.length];
}

/**
 * Formats a Telegram-friendly analytics summary.
 */
export async function formatAnalyticsReport(brand) {
  const { stats } = await fetchStats();
  const { totals, services } = stats;
  const decided = totals.approved + totals.regenerated + totals.skipped;
  const approvalRate =
    decided > 0 ? `${Math.round((totals.approved / decided) * 100)}%` : 'N/A';

  let bestService = null;
  let bestScore = -1;

  const serviceLines = brand.services.map((svc) => {
    const s = services[svc.id] || {
      generated: 0,
      approved: 0,
      regenerated: 0,
      skipped: 0,
    };
    const svcDecided = s.approved + s.regenerated + s.skipped;
    const rate =
      svcDecided > 0 ? Math.round((s.approved / svcDecided) * 100) : null;
    if (s.approved > 0 && (rate ?? 0) > bestScore) {
      bestScore = rate ?? 0;
      bestService = svc.name;
    }
    const rateStr = rate !== null ? `${rate}%` : '—';
    return `• ${svc.id}: ${s.approved}✅ / ${s.regenerated}🔄 / ${s.skipped}⏭️ (${rateStr})`;
  });

  return (
    '📊 Submeans Marketing Analytics\n\n' +
    `• Generated: ${totals.generated} (${totals.posters} posters, ${totals.videos} videos)\n` +
    `• Approved & Posted: ${totals.approved} (${approvalRate} approval rate)\n` +
    `• Top Service: ${bestService || 'Collecting data...'}\n\n` +
    'By Service (Approved / Regen / Skip):\n' +
    serviceLines.join('\n')
  );
}
