# Submeans AI Marketing Agent

Automated AI marketing assistant for **Submeans** (`https://www.submeans.com`) that generates written advert posts, branded images, and short vertical videos — with a **review-before-posting** approval flow on Telegram before publishing across platforms.

## Folder Structure

```text
submeans-ai-agent/
├── README.md                          # Master guide & Phase 1-4 roadmap
├── package.json                       # Zero-dependency Node 20+ ESM project
├── vercel.json                        # Vercel serverless function config
├── .env.example                       # Placeholder API keys (copy to .env when deploying)
├── .github/
│   └── workflows/
│       └── daily-advert.yml           # Daily 8:00 AM WAT cron + manual trigger
├── api/
│   └── telegram-webhook.mjs           # Handles Approve / Regenerate / Skip & /generate
├── src/
│   ├── config.mjs                     # Env & Brand Brain loader
│   ├── gemini.mjs                     # Gemini text + image generation
│   ├── telegram.mjs                   # Telegram Bot API helpers
│   ├── generate.mjs                   # Main advert generator
│   └── set-webhook.mjs                # One-time Telegram webhook registration
├── brand/
│   ├── submeans-brand.json            # Submeans Brand Brain (colors, services, tone, links)
│   └── prompt-templates.md            # Ready-to-use AI prompt templates (captions, images, video)
└── workflows/
    └── phase1-architecture.md         # Step-by-step Phase 1 flow (Telegram + Text & Images)
```

## Phase 1–4 Roadmap

### Phase 1 (Start Here): Telegram + Advert Text & Images
1. **Create your Telegram Bot** with `@BotFather` and save the bot token.
2. **Create a Submeans Telegram Channel** (public or private) and add your bot as an Admin.
3. **Get a Gemini API Key** (for generating catchy captions + branded advert posters).
4. **Daily Flow:** Generate 1–2 adverts per day → send to your private Telegram chat for approval → on tap of **Approve**, auto-post to your Submeans Telegram Channel (and give you the exact file + caption to forward to WhatsApp Status in 1 tap).

### Phase 2: Short Video Generation (9:16 Reels / TikTok / Status)
- Animate advert scenes + bold headline text + voiceover/background audio in the cloud (GitHub Actions or a cloud worker — no local Node/FFmpeg required).

### Phase 3: Connect Social Platforms
- **Facebook Page & Instagram Business:** Free via Meta Graph API.
- **WhatsApp:** Use WhatsApp Business Cloud API for broadcasts; for personal WhatsApp Status, forward the approved post sent to your Telegram.
- **TikTok:** Connect via TikTok Content Posting API or a multi-platform scheduler (e.g., Metricool / Buffer / Ayrshare).

### Phase 4: Full Automation & Analytics
- Schedule daily morning generation with a cloud cron job / GitHub Actions workflow.
- Track which services (Data, Airtime, Cable TV, Electricity, Exam Pins) and hooks get the most clicks/engagement.

## Security Note
- Never commit your real `.env` file or API keys to GitHub. Keep real keys only inside `.env` (local) or GitHub Actions / Cloud Environment Secrets.
