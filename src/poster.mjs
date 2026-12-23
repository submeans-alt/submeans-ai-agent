import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { ROOT_DIR } from './config.mjs';

const FONT_REGULAR = resolve(ROOT_DIR, 'assets', 'fonts', 'Roboto-Regular.ttf');
const FONT_BOLD = resolve(ROOT_DIR, 'assets', 'fonts', 'Roboto-Bold.ttf');
const MODELS_DIR = resolve(ROOT_DIR, 'assets', 'models');

function loadModelDataUri(index = 0) {
  if (!existsSync(MODELS_DIR)) return null;
  const files = readdirSync(MODELS_DIR)
    .filter((f) => /\.(jpe?g|png)$/i.test(f))
    .sort();
  if (files.length === 0) return null;

  const picked = files[Math.abs(index) % files.length];
  const ext = picked.toLowerCase().endsWith('.png') ? 'png' : 'jpeg';
  const base64 = readFileSync(resolve(MODELS_DIR, picked)).toString('base64');
  return `data:image/${ext};base64,${base64}`;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Simple word-wrapper for SVG <text> lines.
 */
function wrapLines(text, maxCharsPerLine, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

/**
 * Renders a 1080x1080 Submeans branded advert poster PNG using SVG + Resvg.
 * Includes a Submeans brand-ambassador portrait when available in assets/models/.
 * Returns { buffer, mimeType }.
 */
export function renderBrandedPoster({
  brand,
  service,
  headline,
  subtext,
  dayIndex = 0,
}) {
  const { primaryBlue, skyBlue, lightCyan, deepSapphire } = brand.colors;
  const portraitUri = loadModelDataUri(dayIndex);
  const hasPortrait = Boolean(portraitUri);

  const headlineLines = wrapLines(headline, hasPortrait ? 13 : 18, 3);
  const subtextLines = wrapLines(subtext, hasPortrait ? 24 : 34, 3);
  const providers = (service.providers || []).slice(0, hasPortrait ? 4 : 5);

  const headlineStartY = 300;
  const headlineLineHeight = hasPortrait ? 72 : 84;
  const headlineFontSize = hasPortrait ? 58 : 70;
  const headlineSvg = headlineLines
    .map(
      (line, i) =>
        `<text x="86" y="${headlineStartY + i * headlineLineHeight}" font-family="Roboto" font-size="${headlineFontSize}" font-weight="700" fill="#ffffff" letter-spacing="-1">${escapeXml(
          line
        )}</text>`
    )
    .join('\n');

  const subtextStartY =
    headlineStartY + headlineLines.length * headlineLineHeight + 30;
  const subtextSvg = subtextLines
    .map(
      (line, i) =>
        `<text x="86" y="${subtextStartY + i * 44}" font-family="Roboto" font-size="${
          hasPortrait ? 30 : 34
        }" font-weight="400" fill="#bae6fd">${escapeXml(line)}</text>`
    )
    .join('\n');

  // Provider pills
  let pillX = 86;
  const pillY = 740;
  const providerPillsSvg = providers
    .map((p) => {
      const label = escapeXml(p);
      const pillW = Math.max(96, p.length * 16 + 42);
      const svg = `
        <rect x="${pillX}" y="${pillY}" width="${pillW}" height="48" rx="24" fill="rgba(14,165,233,0.18)" stroke="${lightCyan}" stroke-opacity="0.45" stroke-width="2"/>
        <text x="${pillX + pillW / 2}" y="${pillY + 32}" text-anchor="middle" font-family="Roboto" font-size="22" font-weight="700" fill="#ffffff">${label}</text>`;
      pillX += pillW + 14;
      return svg;
    })
    .join('\n');

  const portraitSvg = hasPortrait
    ? `
  <!-- Brand Ambassador Portrait -->
  <defs>
    <clipPath id="portraitClip">
      <rect x="615" y="215" width="380" height="585" rx="34"/>
    </clipPath>
    <linearGradient id="portraitFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="65%" stop-color="${deepSapphire}" stop-opacity="0"/>
      <stop offset="100%" stop-color="${deepSapphire}" stop-opacity="0.72"/>
    </linearGradient>
  </defs>
  <rect x="611" y="211" width="388" height="593" rx="36" fill="none" stroke="${lightCyan}" stroke-opacity="0.45" stroke-width="3"/>
  <image href="${portraitUri}" x="550" y="215" width="510" height="585" preserveAspectRatio="xMidYMin slice" clip-path="url(#portraitClip)"/>
  <rect x="615" y="215" width="380" height="585" rx="34" fill="url(#portraitFade)"/>`
    : '';

  const svg = `<svg width="1080" height="1080" viewBox="0 0 1080 1080" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${deepSapphire}"/>
      <stop offset="55%" stop-color="#0b2956"/>
      <stop offset="100%" stop-color="${primaryBlue}"/>
    </linearGradient>
    <radialGradient id="glow1" cx="85%" cy="15%" r="55%">
      <stop offset="0%" stop-color="${lightCyan}" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="${deepSapphire}" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glow2" cx="15%" cy="85%" r="50%">
      <stop offset="0%" stop-color="${skyBlue}" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="${deepSapphire}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ctaGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${skyBlue}"/>
      <stop offset="100%" stop-color="${primaryBlue}"/>
    </linearGradient>
  </defs>

  <!-- Background -->
  <rect width="1080" height="1080" fill="url(#bgGrad)"/>
  <rect width="1080" height="1080" fill="url(#glow1)"/>
  <rect width="1080" height="1080" fill="url(#glow2)"/>

  <!-- Subtle decorative circles -->
  <circle cx="940" cy="140" r="220" fill="none" stroke="${lightCyan}" stroke-opacity="0.14" stroke-width="2"/>
  <circle cx="940" cy="140" r="140" fill="none" stroke="${lightCyan}" stroke-opacity="0.2" stroke-width="2"/>

  <!-- Glass Card Frame -->
  <rect x="48" y="48" width="984" height="984" rx="40" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.14)" stroke-width="2"/>

  <!-- Top Brand Header -->
  <rect x="90" y="100" width="210" height="54" rx="27" fill="${primaryBlue}"/>
  <text x="195" y="136" text-anchor="middle" font-family="Roboto" font-size="26" font-weight="800" fill="#ffffff" letter-spacing="3">SUBMEANS</text>

  <rect x="320" y="100" width="320" height="54" rx="27" fill="rgba(255,255,255,0.09)" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
  <text x="480" y="135" text-anchor="middle" font-family="Roboto" font-size="21" font-weight="600" fill="${lightCyan}">${escapeXml(
    service.name.toUpperCase()
  )}</text>

  <!-- Accent Bar -->
  <rect x="86" y="210" width="96" height="8" rx="4" fill="${lightCyan}"/>

  <!-- Headline, Subtext & Portrait -->
  ${portraitSvg}
  ${headlineSvg}
  ${subtextSvg}

  <!-- Providers Label & Pills -->
  <text x="86" y="712" font-family="Roboto" font-size="19" font-weight="700" fill="#7dd3fc" letter-spacing="1.5">SUPPORTED NETWORKS &amp; BILLERS</text>
  ${providerPillsSvg}

  <!-- Bottom CTA Bar -->
  <rect x="90" y="860" width="900" height="110" rx="28" fill="url(#ctaGrad)"/>
  <text x="135" y="925" font-family="Roboto" font-size="34" font-weight="800" fill="#ffffff">Visit www.submeans.com</text>
  <text x="945" y="923" text-anchor="end" font-family="Roboto" font-size="22" font-weight="600" fill="#e0f2fe">Fast • Reliable • 24/7</text>
</svg>`;

  const resvg = new Resvg(svg, {
    font: {
      fontFiles: [FONT_REGULAR, FONT_BOLD],
      loadSystemFonts: false,
      defaultFontFamily: 'Roboto',
    },
    fitTo: {
      mode: 'width',
      value: 1080,
    },
  });

  const pngData = resvg.render();
  return {
    buffer: pngData.asPng(),
    mimeType: 'image/png',
  };
}

/**
 * Renders a 1080x1920 (9:16) vertical video scene slide PNG for Phase 2 Reels/TikTok/Status.
 */
export function renderVideoSceneSlide({
  brand,
  service,
  sceneIndex,
  badge,
  headline,
  subtext,
  dayIndex = 0,
}) {
  const { primaryBlue, skyBlue, lightCyan, deepSapphire } = brand.colors;
  const portraitUri = loadModelDataUri(dayIndex + sceneIndex);
  const hasPortrait = Boolean(portraitUri);

  const headlineLines = wrapLines(headline, 15, 3);
  const subtextLines = wrapLines(subtext, 28, 3);
  const providers = (service.providers || []).slice(0, 4);

  const accentColors = [skyBlue, lightCyan, '#22d3ee'];
  const accent = accentColors[sceneIndex % accentColors.length];

  const headlineStartY = hasPortrait ? 1050 : 660;
  const headlineLineHeight = 96;
  const headlineSvg = headlineLines
    .map(
      (line, i) =>
        `<text x="540" y="${headlineStartY + i * headlineLineHeight}" text-anchor="middle" font-family="Roboto" font-size="78" font-weight="700" fill="#ffffff">${escapeXml(
          line
        )}</text>`
    )
    .join('\n');

  const subtextStartY =
    headlineStartY + headlineLines.length * headlineLineHeight + 36;
  const subtextSvg = subtextLines
    .map(
      (line, i) =>
        `<text x="540" y="${subtextStartY + i * 52}" text-anchor="middle" font-family="Roboto" font-size="38" font-weight="400" fill="#bae6fd">${escapeXml(
          line
        )}</text>`
    )
    .join('\n');

  // Show provider pills on scene 2 (index 1)
  let extraSvg = '';
  if (sceneIndex === 1 && providers.length > 0) {
    const totalW = providers.reduce(
      (sum, p) => sum + Math.max(150, p.length * 22 + 56) + 18,
      -18
    );
    let px = Math.max(70, (1080 - totalW) / 2);
    extraSvg = providers
      .map((p) => {
        const w = Math.max(150, p.length * 22 + 56);
        const s = `
          <rect x="${px}" y="1480" width="${w}" height="62" rx="31" fill="rgba(14,165,233,0.22)" stroke="${lightCyan}" stroke-width="2"/>
          <text x="${px + w / 2}" y="1520" text-anchor="middle" font-family="Roboto" font-size="28" font-weight="700" fill="#ffffff">${escapeXml(
          p
        )}</text>`;
        px += w + 18;
        return s;
      })
      .join('\n');
  }

  // Highlighted CTA button on scene 3 (index 2)
  if (sceneIndex === 2) {
    extraSvg = `
      <rect x="140" y="1460" width="800" height="112" rx="56" fill="${primaryBlue}" stroke="${lightCyan}" stroke-width="3"/>
      <text x="540" y="1530" text-anchor="middle" font-family="Roboto" font-size="40" font-weight="700" fill="#ffffff">www.submeans.com</text>`;
  }

  const badgeY = hasPortrait ? 910 : 500;
  const portraitVideoSvg = hasPortrait
    ? `
  <defs>
    <clipPath id="vPortraitClip">
      <rect x="240" y="270" width="600" height="580" rx="44"/>
    </clipPath>
    <linearGradient id="vPortraitFade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="68%" stop-color="${deepSapphire}" stop-opacity="0"/>
      <stop offset="100%" stop-color="${deepSapphire}" stop-opacity="0.78"/>
    </linearGradient>
  </defs>
  <rect x="236" y="266" width="608" height="588" rx="46" fill="none" stroke="${accent}" stroke-opacity="0.55" stroke-width="3"/>
  <image href="${portraitUri}" x="240" y="270" width="600" height="580" preserveAspectRatio="xMidYMin slice" clip-path="url(#vPortraitClip)"/>
  <rect x="240" y="270" width="600" height="580" rx="44" fill="url(#vPortraitFade)"/>`
    : '';

  const svg = `<svg width="1080" height="1920" viewBox="0 0 1080 1920" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="vbg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${deepSapphire}"/>
      <stop offset="60%" stop-color="#0b2956"/>
      <stop offset="100%" stop-color="${primaryBlue}"/>
    </linearGradient>
    <radialGradient id="vglow" cx="50%" cy="42%" r="55%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="${deepSapphire}" stop-opacity="0"/>
    </radialGradient>
  </defs>

  <rect width="1080" height="1920" fill="url(#vbg)"/>
  <rect width="1080" height="1920" fill="url(#vglow)"/>

  <!-- Decorative rings -->
  <circle cx="540" cy="860" r="420" fill="none" stroke="${lightCyan}" stroke-opacity="0.1" stroke-width="3"/>
  <circle cx="540" cy="860" r="560" fill="none" stroke="${lightCyan}" stroke-opacity="0.06" stroke-width="2"/>

  <!-- Top Brand Pill -->
  <rect x="340" y="140" width="400" height="72" rx="36" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.22)" stroke-width="2"/>
  <text x="540" y="187" text-anchor="middle" font-family="Roboto" font-size="32" font-weight="700" fill="#ffffff" letter-spacing="5">SUBMEANS</text>

  ${portraitVideoSvg}

  <!-- Scene Badge -->
  <rect x="390" y="${badgeY}" width="300" height="58" rx="29" fill="${accent}"/>
  <text x="540" y="${badgeY + 38}" text-anchor="middle" font-family="Roboto" font-size="26" font-weight="700" fill="${deepSapphire}" letter-spacing="2">${escapeXml(
    badge.toUpperCase()
  )}</text>

  <!-- Main Copy -->
  ${headlineSvg}
  ${subtextSvg}
  ${extraSvg}

  <!-- Bottom Footer -->
  <text x="540" y="1720" text-anchor="middle" font-family="Roboto" font-size="30" font-weight="700" fill="#ffffff">${escapeXml(
    service.name
  )}</text>
  <text x="540" y="1770" text-anchor="middle" font-family="Roboto" font-size="24" font-weight="400" fill="#7dd3fc">Fast • Reliable • 24/7  |  www.submeans.com</text>
</svg>`;

  const resvg = new Resvg(svg, {
    font: {
      fontFiles: [FONT_REGULAR, FONT_BOLD],
      loadSystemFonts: false,
      defaultFontFamily: 'Roboto',
    },
    fitTo: {
      mode: 'width',
      value: 1080,
    },
  });

  return resvg.render().asPng();
}
