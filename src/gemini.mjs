const GEMINI_BASE_URL =
  'https://generativelanguage.googleapis.com/v1beta/models';

/**
 * Calls the Gemini generateContent REST API, retrying on transient 503/429 errors.
 */
async function callGemini(apiKey, model, payload, retries = 2) {
  const url = `${GEMINI_BASE_URL}/${model}:generateContent`;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      return res.json();
    }

    const errText = await res.text();
    const isTransient = res.status === 503 || res.status === 429;
    if (isTransient && attempt < retries) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    throw new Error(`Gemini API (${model}) failed [${res.status}]: ${errText}`);
  }
}

const FALLBACK_TEXT_MODELS = [
  'gemini-flash-latest',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
];

async function callGeminiTextWithFallback(apiKey, primaryModel, payload) {
  const models = [
    primaryModel,
    ...FALLBACK_TEXT_MODELS.filter((m) => m !== primaryModel),
  ];
  let lastError;
  for (const model of models) {
    try {
      return await callGemini(apiKey, model, payload, 1);
    } catch (err) {
      lastError = err;
      console.warn(`Text model ${model} failed, trying next:`, err.message);
    }
  }
  throw lastError;
}

/**
 * Generates structured advert copy (caption, headline, subtext) for a Submeans service.
 */
export async function generateAdvertCopy({ apiKey, model, brand, service, dayIndex }) {
  const subjectGender = dayIndex % 2 === 0 ? 'woman' : 'man';

  const prompt = `You are the marketing copywriter for ${brand.brandName} (${brand.website}) — "${brand.tagline}".

Generate a social media advert post and poster text for this service:
- Service: ${service.name}
- Providers: ${service.providers.join(', ')}
- Key Benefit: ${service.keyBenefit}
- Target Audience (${brand.audience.region}): ${brand.audience.segments.join('; ')}

Tone & Brand Guidelines:
- ${brand.toneOfVoice.join('\n- ')}
- Always include: ${brand.brandGuidelines.alwaysInclude.join('; ')}
- Strictly avoid: ${brand.brandGuidelines.avoid.join('; ')}

Return ONLY valid JSON with these exact keys:
{
  "caption": "Catchy Telegram/WhatsApp advert post with a strong hook, 2-3 short benefit bullets, a clear CTA to www.submeans.com, 2-4 tasteful emojis max, and 4 relevant hashtags. Keep under 700 characters.",
  "headline": "Short bold poster headline (3-5 words max, e.g. Instant Cheap Data)",
  "subtext": "Short poster subtext (5-8 words max, e.g. MTN, Airtel, Glo & 9mobile 24/7)"
}`;

  const data = await callGeminiTextWithFallback(apiKey, model, {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.85,
      responseMimeType: 'application/json',
    },
  });

  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini returned empty text response for advert copy.');
  }

  const parsed = JSON.parse(rawText);
  return {
    caption: String(parsed.caption || '').trim(),
    headline: String(parsed.headline || service.name).trim(),
    subtext: String(parsed.subtext || service.keyBenefit).trim(),
    subjectGender,
  };
}

/**
 * Generates a 15-second 3-scene vertical video script + voiceover + caption.
 */
export async function generateVideoScript({ apiKey, model, brand, service }) {
  const prompt = `You are the short-video scriptwriter for ${brand.brandName} (${brand.website}) — "${brand.tagline}".

Write a punchy 15-second vertical video (9:16 Reels / TikTok / WhatsApp Status) advertising:
- Service: ${service.name}
- Providers: ${service.providers.join(', ')}
- Key Benefit: ${service.keyBenefit}
- Target Audience (${brand.audience.region}): ${brand.audience.segments.join('; ')}

Tone: ${brand.toneOfVoice.join('; ')}
Avoid: ${brand.brandGuidelines.avoid.join('; ')}

Return ONLY valid JSON with these exact keys:
{
  "scenes": [
    {
      "badge": "HOOK",
      "headline": "Short relatable problem (3-5 words, e.g. Data Finished Mid-Chat?)",
      "subtext": "Short supporting line (5-8 words)"
    },
    {
      "badge": "SUBMEANS",
      "headline": "Solution headline (3-5 words, e.g. Refill in Seconds)",
      "subtext": "Service benefit (5-8 words)"
    },
    {
      "badge": "START NOW",
      "headline": "Action CTA (3-5 words, e.g. Top Up 24/7 Today)",
      "subtext": "Visit www.submeans.com"
    }
  ],
  "voiceover": "Natural, energetic 15-second spoken Nigerian English voiceover (35-42 words max, plain text, no emojis or stage directions) covering hook, Submeans solution, and www.submeans.com CTA.",
  "caption": "Social media caption for Reels/TikTok/Telegram/WhatsApp Status with hook, benefit, CTA to www.submeans.com, 2-4 emojis, and 4 hashtags. Under 600 chars."
}`;

  const data = await callGeminiTextWithFallback(apiKey, model, {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.85,
      responseMimeType: 'application/json',
    },
  });

  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Gemini returned empty text response for video script.');
  }

  const parsed = JSON.parse(rawText);
  const scenes = Array.isArray(parsed.scenes) ? parsed.scenes.slice(0, 3) : [];
  if (scenes.length < 3) {
    throw new Error('Gemini did not return 3 video scenes.');
  }

  return {
    scenes: scenes.map((s) => ({
      badge: String(s.badge || 'SUBMEANS').trim(),
      headline: String(s.headline || service.name).trim(),
      subtext: String(s.subtext || service.keyBenefit).trim(),
    })),
    voiceover: String(parsed.voiceover || '').trim(),
    caption: String(parsed.caption || '').trim(),
  };
}

/**
 * Generates a branded fintech advert poster image using Gemini native image generation.
 * Returns { buffer, mimeType }.
 */
export async function generateAdvertImage({
  apiKey,
  model,
  brand,
  headline,
  subtext,
  subjectGender = 'woman',
  aspectRatio = '1:1',
}) {
  const prompt = `Create a high-resolution, ultra-clean commercial fintech advert poster for ${brand.brandName} (${aspectRatio} square format).
- Subject: A confident, smiling young Nigerian ${subjectGender} in smart-casual attire holding a modern smartphone.
- Brand Palette: Submeans azure (${brand.colors.primaryBlue}), sky blue (${brand.colors.skyBlue}), deep sapphire navy (${brand.colors.deepSapphire}), crisp white text, subtle cyan glow accents.
- Background: Modern glass cityscape / studio bokeh with clean negative space for typography.
- Exact Text (zero typos):
  - Top brand label: SUBMEANS
  - Bold headline: ${headline}
  - Subtext: ${subtext}
  - Footer CTA: Visit www.submeans.com
- Do NOT add phone status bars, watermarks, UI buttons, or extra random text.`;

  const data = await callGemini(apiKey, model, {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
    },
  });

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const imagePart = parts.find((p) => p.inlineData?.data);

  if (!imagePart) {
    throw new Error('Gemini image model did not return an inlineData image.');
  }

  const { data: base64Data, mimeType = 'image/png' } = imagePart.inlineData;
  return {
    buffer: Buffer.from(base64Data, 'base64'),
    mimeType,
  };
}
