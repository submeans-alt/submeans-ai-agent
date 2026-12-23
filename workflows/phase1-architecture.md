# Phase 1 Architecture: Telegram + Advert Text & Images

```mermaid
flowchart LR
    A["Daily Schedule (or Manual Trigger)"] --> B["Read Submeans Brand Brain"]
    B --> C["AI Generates Caption + Advert Image"]
    C --> D["Send Preview to Your Private Telegram"]
    D --> E{"Your Decision"}
    E -- "Approve" --> F["Auto-Post to Submeans Telegram Channel"]
    F --> G["1-Tap Forward to WhatsApp Status"]
    E -- "Regenerate" --> C
```

## Exact Setup Checklist (Phase 1)

1. **Create a Telegram Bot:**
   - Open Telegram → search for `@BotFather` → send `/newbot`.
   - Name it e.g. `Submeans Marketing Bot` and username e.g. `submeans_marketing_bot`.
   - Copy the **Bot Token** into `TELEGRAM_BOT_TOKEN`.
2. **Create Your Submeans Channel:**
   - Create a Telegram Channel (e.g., `Submeans Official Deals`).
   - Add your new bot as an **Administrator** with permission to **Post Messages**.
   - Note the channel `@username` or ID for `TELEGRAM_CHANNEL_ID`.
3. **Get Your Private Chat ID:**
   - Message `@userinfobot` on Telegram to get your personal numeric chat ID for `TELEGRAM_ADMIN_CHAT_ID`.
4. **Get Your AI Key:**
   - Create a **Gemini API Key** at Google AI Studio (`https://aistudio.google.com/apikey`).
   - Save it into `GEMINI_API_KEY` (inside GitHub Actions Secrets or your cloud runner).
5. **Run on Cloud (Zero Local Install Needed):**
   - Since Node.js/Python are not installed on this PC, we will deploy Phase 1 as a lightweight **GitHub Actions workflow** (or free-tier cloud scheduler) so it runs automatically every morning even when your PC is off!
