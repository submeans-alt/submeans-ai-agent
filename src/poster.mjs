import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { ROOT_DIR } from './config.mjs';

const FONT_REGULAR = resolve(ROOT_DIR, 'assets', 'fonts', 'Roboto-Regular.ttf');
const FONT_BOLD = resolve(ROOT_DIR, 'assets', 'fonts', 'Roboto-Bold.ttf');
const MODELS_DIR = resolve(ROOT_DIR, 'assets', 'models');

const ACCENT_PALETTE = ['#38bdf8', '#7dd3fc', '#f59e0b', '#34d399', '#fbbf24'];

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
function wrapLines(text, maxCharsPerLine, maxLines = 2) {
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
 * Renders the 4 Nigerian telecom network pills (MTN, Airtel, Glo, 9mobile)
 * with circular brand badges inside frosted pills.
 */
function renderNetworkLogoPillsSvg(centerX, y) {
  const nets = [
    {
      name: 'MTN',
      w: 178,
      bg: '#facc15',
      badge: (cx, cy) =>
        `<circle cx="${cx}" cy="${cy}" r="20" fill="#facc15"/>` +
        `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="Roboto" font-size="13" font-weight="700" fill="#0f172a">MTN</text>`,
    },
    {
      name: 'Airtel',
      w: 190,
      bg: '#e11d48',
      badge: (cx, cy) =>
        `<circle cx="${cx}" cy="${cy}" r="20" fill="#e11d48"/>` +
        `<path d="M ${cx - 6} ${cy + 7} C ${cx - 10} ${cy - 4}, ${cx + 2} ${cy - 12}, ${cx + 8} ${cy - 4} C ${cx + 12} ${cy + 2}, ${cx + 2} ${cy + 10}, ${cx - 2} ${cy + 4} C ${cx - 4} ${cy + 1}, ${cx + 2} ${cy - 3}, ${cx + 5} ${cy}" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/>`,
    },
    {
      name: 'Glo',
      w: 165,
      bg: '#16a34a',
      badge: (cx, cy) =>
        `<circle cx="${cx}" cy="${cy}" r="20" fill="#16a34a"/>` +
        `<text x="${cx}" y="${cy + 5}" text-anchor="middle" font-family="Roboto" font-size="15" font-weight="700" fill="#ffffff">glo</text>`,
    },
    {
      name: '9mobile',
      w: 225,
      bg: '#065f46',
      badge: (cx, cy) =>
        `<circle cx="${cx}" cy="${cy}" r="20" fill="#065f46"/>` +
        `<text x="${cx}" y="${cy + 8}" text-anchor="middle" font-family="Roboto" font-size="24" font-weight="700" fill="#d9f99d">9</text>`,
    },
  ];

  const gap = 18;
  const totalW = nets.reduce((s, n) => s + n.w, 0) + gap * (nets.length - 1);
  let x = centerX - totalW / 2;

  return nets
    .map((n) => {
      const cx = x + 29;
      const cy = y + 29;
      const svg = `
        <rect x="${x}" y="${y}" width="${n.w}" height="58" rx="29" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.75)" stroke-width="2"/>
        ${n.badge(cx, cy)}
        <text x="${x + 60}" y="${y + 38}" font-family="Roboto" font-size="25" font-weight="700" fill="#ffffff">${n.name}</text>`;
      x += n.w + gap;
      return svg;
    })
    .join('\n');
}

/**
 * Renders generic frosted provider pills for Cable TV, Electricity, and Exam PINs.
 */
function renderProviderPillsSvg(providers, centerX, y) {
  const list = (providers || []).slice(0, 4);
  if (list.length === 0) return '';

  const gap = 16;
  const widths = list.map((p) => Math.max(128, p.length * 15 + 48));
  const totalW = widths.reduce((s, w) => s + w, 0) + gap * (list.length - 1);
  let x = centerX - totalW / 2;

  return list
    .map((p, i) => {
      const w = widths[i];
      const svg = `
        <rect x="${x}" y="${y}" width="${w}" height="46" rx="23" fill="rgba(7,25,54,0.65)" stroke="#38bdf8" stroke-opacity="0.7" stroke-width="2"/>
        <text x="${x + w / 2}" y="${y + 31}" text-anchor="middle" font-family="Roboto" font-size="22" font-weight="700" fill="#ffffff">${escapeXml(
        p
      )}</text>`;
      x += w + gap;
      return svg;
    })
    .join('\n');
}

/**
 * Renders a 1080x1080 Submeans branded advert poster PNG using SVG + Resvg.
 * Features centered layout, rotating modest female outfits, and branded network pills.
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
  const accentColor = ACCENT_PALETTE[Math.abs(dayIndex) % ACCENT_PALETTE.length];
  const isTelecom = service.id === 'data' || service.id === 'airtime';

  const headlineLines = wrapLines(headline, 18, 2);
  const line1 = headlineLines[0] || service.name;
  const line2 = headlineLines[1] || '';

  const headlineSvg = line2
    ? `<text x="540" y="168" text-anchor="middle" font-family="Roboto" font-size="68" font-weight="700" fill="#ffffff" letter-spacing="-1">${escapeXml(
        line1
      )}</text>
       <text x="540" y="242" text-anchor="middle" font-family="Roboto" font-size="68" font-weight="700" fill="${accentColor}" letter-spacing="-1">${escapeXml(
        line2
      )}</text>`
    : `<text x="540" y="198" text-anchor="middle" font-family="Roboto" font-size="68" font-weight="700" fill="#ffffff" letter-spacing="-1">${escapeXml(
        line1
      )}</text>`;

  const pillsSvg = isTelecom
    ? renderNetworkLogoPillsSvg(540, 852)
    : renderProviderPillsSvg(service.providers, 540, 274);

  const portraitY = isTelecom ? 290 : 330;
  const portraitSize = 680;
  const portraitX = (1080 - portraitSize) / 2;

  const portraitSvg = portraitUri
    ? `
  <defs>
    <radialGradient id="edgeFade" cx="50%" cy="48%" r="50%">
      <stop offset="58%" stop-color="#ffffff" stop-opacity="1"/>
      <stop offset="88%" stop-color="#ffffff" stop-opacity="0.4"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <mask id="portraitMask">
      <rect x="${portraitX}" y="${portraitY}" width="${portraitSize}" height="${portraitSize}" fill="url(#edgeFade)"/>
    </mask>
  </defs>
  <image href="${portraitUri}" x="${portraitX}" y="${portraitY}" width="${portraitSize}" height="${portraitSize}" preserveAspectRatio="xMidYMin slice" mask="url(#portraitMask)"/>`
    : '';

  const svg = `<svg width="1080" height="1080" viewBox="0 0 1080 1080" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${deepSapphire}"/>
      <stop offset="55%" stop-color="#0a2652"/>
      <stop offset="100%" stop-color="${deepSapphire}"/>
    </linearGradient>
    <radialGradient id="glowTop" cx="50%" cy="18%" r="55%">
      <stop offset="0%" stop-color="${lightCyan}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${deepSapphire}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ctaGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${skyBlue}"/>
      <stop offset="100%" stop-color="${primaryBlue}"/>
    </linearGradient>
  </defs>

  <rect width="1080" height="1080" fill="url(#bgGrad)"/>
  <rect width="1080" height="1080" fill="url(#glowTop)"/>
  <rect x="24" y="24" width="1032" height="1032" rx="36" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="2"/>

  <!-- Portrait -->
  ${portraitSvg}

  <!-- Top Brand Pill -->
  <rect x="290" y="46" width="500" height="46" rx="23" fill="rgba(7,25,54,0.72)" stroke="#38bdf8" stroke-opacity="0.7" stroke-width="2"/>
  <text x="540" y="77" text-anchor="middle" font-family="Roboto" font-size="22" font-weight="700" fill="#ffffff" letter-spacing="1.5">SUBMEANS DIGITAL SERVICES</text>

  <!-- Centered Headline -->
  ${headlineSvg}

  <!-- Pills (Network Badges or Billers) -->
  ${pillsSvg}

  <!-- Bottom CTA Pill -->
  <rect x="140" y="946" width="800" height="76" rx="38" fill="url(#ctaGrad)" stroke="#7dd3fc" stroke-opacity="0.7" stroke-width="2"/>
  <text x="540" y="995" text-anchor="middle" font-family="Roboto" font-size="34" font-weight="700" fill="#ffffff">Buy at www.submeans.com</text>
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
  const accent = ACCENT_PALETTE[(Math.abs(dayIndex) + sceneIndex) % ACCENT_PALETTE.length];
  const isTelecom = service.id === 'data' || service.id === 'airtime';

  const headlineLines = wrapLines(headline, 16, 2);
  const subtextLines = wrapLines(subtext, 30, 2);

  const headlineStartY = 390;
  const headlineLineHeight = 94;
  const headlineSvg = headlineLines
    .map(
      (line, i) =>
        `<text x="540" y="${headlineStartY + i * headlineLineHeight}" text-anchor="middle" font-family="Roboto" font-size="76" font-weight="700" fill="${
          i === 1 ? accent : '#ffffff'
        }">${escapeXml(line)}</text>`
    )
    .join('\n');

  const subtextStartY =
    headlineStartY + headlineLines.length * headlineLineHeight + 20;
  const subtextSvg = subtextLines
    .map(
      (line, i) =>
        `<text x="540" y="${subtextStartY + i * 48}" text-anchor="middle" font-family="Roboto" font-size="34" font-weight="400" fill="#bae6fd">${escapeXml(
          line
        )}</text>`
    )
    .join('\n');

  const pillsSvg = isTelecom
    ? renderNetworkLogoPillsSvg(540, 1520)
    : renderProviderPillsSvg(service.providers, 540, 1520);

  const portraitVideoSvg = portraitUri
    ? `
  <defs>
    <radialGradient id="vEdgeFade" cx="50%" cy="48%" r="50%">
      <stop offset="60%" stop-color="#ffffff" stop-opacity="1"/>
      <stop offset="88%" stop-color="#ffffff" stop-opacity="0.45"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
    <mask id="vPortraitMask">
      <rect x="130" y="640" width="820" height="820" fill="url(#vEdgeFade)"/>
    </mask>
  </defs>
  <image href="${portraitUri}" x="130" y="640" width="820" height="820" preserveAspectRatio="xMidYMin slice" mask="url(#vPortraitMask)"/>`
    : '';

  const svg = `<svg width="1080" height="1920" viewBox="0 0 1080 1920" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="vbg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${deepSapphire}"/>
      <stop offset="55%" stop-color="#0a2652"/>
      <stop offset="100%" stop-color="${deepSapphire}"/>
    </linearGradient>
    <radialGradient id="vglow" cx="50%" cy="32%" r="55%">
      <stop offset="0%" stop-color="${accent}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${deepSapphire}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="vCtaGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${skyBlue}"/>
      <stop offset="100%" stop-color="${primaryBlue}"/>
    </linearGradient>
  </defs>

  <rect width="1080" height="1920" fill="url(#vbg)"/>
  <rect width="1080" height="1920" fill="url(#vglow)"/>

  ${portraitVideoSvg}

  <!-- Top Brand Pill -->
  <rect x="270" y="130" width="540" height="58" rx="29" fill="rgba(7,25,54,0.72)" stroke="#38bdf8" stroke-opacity="0.7" stroke-width="2"/>
  <text x="540" y="168" text-anchor="middle" font-family="Roboto" font-size="25" font-weight="700" fill="#ffffff" letter-spacing="1.5">SUBMEANS DIGITAL SERVICES</text>

  <!-- Scene Badge -->
  <rect x="390" y="230" width="300" height="50" rx="25" fill="${accent}"/>
  <text x="540" y="264" text-anchor="middle" font-family="Roboto" font-size="24" font-weight="700" fill="${deepSapphire}" letter-spacing="2">${escapeXml(
    badge.toUpperCase()
  )}</text>

  ${headlineSvg}
  ${subtextSvg}
  ${pillsSvg}

  <!-- Bottom CTA -->
  <rect x="140" y="1650" width="800" height="96" rx="48" fill="url(#vCtaGrad)" stroke="#7dd3fc" stroke-opacity="0.75" stroke-width="2"/>
  <text x="540" y="1711" text-anchor="middle" font-family="Roboto" font-size="38" font-weight="700" fill="#ffffff">Buy at www.submeans.com</text>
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
