import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { recordEvent, selectSmartService } from './analytics.mjs';
import { getEnvConfig, loadBrand, ROOT_DIR } from './config.mjs';
import { generateVideoScript } from './gemini.mjs';
import { getDayOfYear } from './generate.mjs';
import { renderVideoSceneSlide } from './poster.mjs';
import { sendMessage, sendVideoPreviewToAdmin } from './telegram.mjs';

const OUTPUT_DIR = resolve(ROOT_DIR, 'output');

function tryGenerateVoiceover(text, outPath, dayIndex) {
  const voice =
    dayIndex % 2 === 0 ? 'en-NG-EzinneNeural' : 'en-NG-AbeoNeural';
  try {
    execFileSync(
      'edge-tts',
      ['--voice', voice, '--text', text, '--write-media', outPath],
      { stdio: 'inherit' }
    );
    return existsSync(outPath);
  } catch (err) {
    console.warn(
      `edge-tts voiceover failed (continuing without voiceover): ${err.message}`
    );
    return false;
  }
}

function getAudioDurationSeconds(audioPath) {
  try {
    const out = execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'default=noprint_wrappers=1:nokey=1',
        audioPath,
      ],
      { encoding: 'utf8' }
    ).trim();
    const val = parseFloat(out);
    return Number.isFinite(val) && val > 1 ? val : 15;
  } catch {
    return 15;
  }
}

function buildVideoWithFfmpeg({ slidePaths, audioPath, hasAudio, outMp4 }) {
  // Target at least 15s total across 3 scenes (with 0.5s xfade overlaps = 1.0s)
  const audioDur = hasAudio ? getAudioDurationSeconds(audioPath) : 15;
  const totalDur = Math.max(15, Math.ceil(audioDur) + 1);
  const fadeDur = 0.5;
  const sceneDur = Number(((totalDur + fadeDur * 2) / 3).toFixed(2));
  const fps = 30;
  const framesPerScene = Math.round(sceneDur * fps);

  const offset1 = Number((sceneDur - fadeDur).toFixed(2));
  const offset2 = Number((sceneDur * 2 - fadeDur * 2).toFixed(2));

  const filterComplex = [
    `[0:v]fps=${fps},scale=1080:1920,setsar=1,setpts=PTS-STARTPTS[v0]`,
    `[1:v]fps=${fps},scale=1080:1920,setsar=1,setpts=PTS-STARTPTS[v1]`,
    `[2:v]fps=${fps},scale=1080:1920,setsar=1,setpts=PTS-STARTPTS[v2]`,
    `[v0][v1]xfade=transition=fade:duration=${fadeDur}:offset=${offset1}[v01]`,
    `[v01][v2]xfade=transition=fade:duration=${fadeDur}:offset=${offset2},format=yuv420p[vout]`,
  ].join(';');

  const args = [
    '-y',
    '-loop',
    '1',
    '-t',
    String(sceneDur),
    '-i',
    slidePaths[0],
    '-loop',
    '1',
    '-t',
    String(sceneDur),
    '-i',
    slidePaths[1],
    '-loop',
    '1',
    '-t',
    String(sceneDur),
    '-i',
    slidePaths[2],
    ...(hasAudio ? ['-i', audioPath] : []),
    '-filter_complex',
    filterComplex,
    '-map',
    '[vout]',
    ...(hasAudio ? ['-map', '3:a', '-c:a', 'aac', '-b:a', '128k'] : []),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-movflags',
    '+faststart',
    '-shortest',
    outMp4,
  ];

  execFileSync('ffmpeg', args, { stdio: 'inherit' });
}

export async function runVideoGeneration(requestedServiceId) {
  const env = getEnvConfig();
  const brand = loadBrand();
  const dayIndex = getDayOfYear();
  const service = await selectSmartService(
    brand,
    requestedServiceId,
    dayIndex
  );

  mkdirSync(OUTPUT_DIR, { recursive: true });
  console.log(`Generating 9:16 video for service: ${service.name} (${service.id})`);

  const script = await generateVideoScript({
    apiKey: env.geminiApiKey,
    model: env.geminiTextModel,
    brand,
    service,
  });

  const slidePaths = script.scenes.map((scene, idx) => {
    const png = renderVideoSceneSlide({
      brand,
      service,
      sceneIndex: idx,
      badge: scene.badge,
      headline: scene.headline,
      subtext: scene.subtext,
      dayIndex,
    });
    const slidePath = resolve(OUTPUT_DIR, `scene-${idx + 1}.png`);
    writeFileSync(slidePath, png);
    return slidePath;
  });

  const audioPath = resolve(OUTPUT_DIR, 'voiceover.mp3');
  const hasAudio = tryGenerateVoiceover(script.voiceover, audioPath, dayIndex);

  const outMp4 = resolve(OUTPUT_DIR, 'submeans-reel.mp4');
  buildVideoWithFfmpeg({ slidePaths, audioPath, hasAudio, outMp4 });

  const videoBuffer = readFileSync(outMp4);
  const result = await sendVideoPreviewToAdmin({
    botToken: env.telegramBotToken,
    adminChatId: env.telegramAdminChatId,
    videoBuffer,
    caption: script.caption,
    serviceId: service.id,
  });

  await recordEvent({
    serviceId: service.id,
    format: 'video',
    action: 'generated',
  });

  console.log(
    `Video preview sent to admin chat ${env.telegramAdminChatId} (message_id: ${result.message_id})`
  );
  return { service, hasAudio, messageId: result.message_id };
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  const argService = process.argv
    .find((a) => a.startsWith('--service='))
    ?.split('=')[1];
  const serviceId = argService || process.env.SERVICE_ID || 'auto';

  runVideoGeneration(serviceId).catch(async (err) => {
    console.error('Video generation failed:', err);
    try {
      const env = getEnvConfig();
      await sendMessage({
        botToken: env.telegramBotToken,
        chatId: env.telegramAdminChatId,
        text: `⚠️ Video generation failed: ${err.message}`,
      });
    } catch {
      // ignore notification failure
    }
    process.exit(1);
  });
}
