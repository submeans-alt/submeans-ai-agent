import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { ROOT_DIR } from './config.mjs';

const FONT_REGULAR = resolve(ROOT_DIR, 'assets', 'fonts', 'Roboto-Regular.ttf');
const FONT_BOLD = resolve(ROOT_DIR, 'assets', 'fonts', 'Roboto-Bold.ttf');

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
 * Returns { buffer, mimeType }.
 */
export function renderBrandedPoster({ brand, service, headline, subtext }) {
  const { primaryBlue, skyBlue, lightCyan, deepSapphire } = brand.colors;
  const headlineLines = wrapLines(headline, 18, 3);
  const subtextLines = wrapLines(subtext, 34, 2);
  const providers = (service.providers || []).slice(0, 5);

  const headlineStartY = 340;
  const headlineLineHeight = 84;
  const headlineSvg = headlineLines
    .map(
      (line, i) =>
        `<text x="90" y="${headlineStartY + i * headlineLineHeight}" font-family="Roboto" font-size="70" font-weight="800" fill="#ffffff" letter-spacing="-1">${escapeXml(
          line
        )}</text>`
    )
    .join('\n');

  const subtextStartY =
    headlineStartY + headlineLines.length * headlineLineHeight + 36;
  const subtextSvg = subtextLines
    .map(
      (line, i) =>
        `<text x="90" y="${subtextStartY + i * 48}" font-family="Roboto" font-size="34" font-weight="500" fill="#bae6fd">${escapeXml(
          line
        )}</text>`
    )
    .join('\n');

  // Provider pills
  let pillX = 90;
  const pillY = 740;
  const providerPillsSvg = providers
    .map((p) => {
      const label = escapeXml(p);
      const pillW = Math.max(110, p.length * 18 + 48);
      const svg = `
        <rect x="${pillX}" y="${pillY}" width="${pillW}" height="52" rx="26" fill="rgba(14,165,233,0.18)" stroke="${lightCyan}" stroke-opacity="0.45" stroke-width="2"/>
        <text x="${pillX + pillW / 2}" y="${pillY + 34}" text-anchor="middle" font-family="Roboto" font-size="24" font-weight="700" fill="#ffffff">${label}</text>`;
      pillX += pillW + 16;
      return svg;
    })
    .join('\n');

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
  <rect x="90" y="210" width="96" height="8" rx="4" fill="${lightCyan}"/>

  <!-- Headline & Subtext -->
  ${headlineSvg}
  ${subtextSvg}

  <!-- Providers Label & Pills -->
  <text x="90" y="712" font-family="Roboto" font-size="20" font-weight="600" fill="#7dd3fc" letter-spacing="2">SUPPORTED NETWORKS &amp; BILLERS</text>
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
