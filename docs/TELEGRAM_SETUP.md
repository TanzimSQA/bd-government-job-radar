# Telegram Bot Setup Guide

1. Open Telegram and message **@BotFather** (`https://t.me/BotFather`).
2. Send `/newbot`.
3. Set display name: `BD Government Job Radar`.
4. Set username: `BDGovtJobRadarBot` (or an available alternative such as `BDGovtJobRadar_Bot`).
5. Copy the HTTP API token (never share it publicly or commit it to GitHub).
6. Start a chat with your new bot and send `/start`.
7. Retrieve your numeric `chat_id` by opening `https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates` in your browser.
8. Add both values to GitHub Repository **Settings → Secrets and variables → Actions**:
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHAT_ID`
9. Optionally add the same values to your local `.env` file (which is gitignored).
