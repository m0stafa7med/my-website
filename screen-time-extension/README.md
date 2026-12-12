# Screen Time extension

Tracks how long the active Chrome tab spends on each website and syncs daily totals to
`/admin/screen-time` on the website. Only domains and seconds leave the browser, never full URLs.

## Setup
1. **Server:** set `SCREEN_TIME_INGEST_KEY` in the VPS `.env` (any long random string, e.g. `openssl rand -hex 32`),
   then `docker-compose up -d` so the backend picks it up.
2. **Chrome:** open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, pick this folder.
3. **Options:** right-click the extension icon → **Options**. Enter the API URL
   (`https://mostafadarwesh.com/api`) and the same ingest key, click **Save**, then **Sync now**.

## What counts
- Only the active tab of the focused Chrome window.
- Pauses when Chrome isn't in front, the screen is locked, or you've been idle for 60s —
  unless the tab is playing audio (so watching a video still counts).
- Syncs every 5 minutes. It sends cumulative totals for today and yesterday, so a retry never double-counts.

## Tech YouTube account
Open a YouTube tab signed in to your tech account, click the extension icon, then **Mark as tech**.
From then on, time on that account is recorded as `tech.youtube.com` (shown as "YouTube (tech account)")
and counts as Productive. Other accounts stay `youtube.com` (Waste). The account id is read from
YouTube's page and stays in this browser; only the site name and seconds are synced.

Categories (Waste / Productive / Neutral) are set on the admin page. The popup's
"Distractions" number uses the built-in list in `shared.js`.
