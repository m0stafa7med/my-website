// Screen Time service worker.
//
// Time is recorded in "segments": {domain, start}. Whenever something changes (tab switch, URL change,
// window focus, idle state) or the 1-minute tick fires, the open segment is closed — its seconds are
// added to totals[date][domain] — and a new one is opened for whatever is in front now.
// The worker can be stopped at any moment, so the open segment lives in chrome.storage.session.

import { DEFAULT_API_URL, TECH_YOUTUBE, domainOf, localDate } from './shared.js';

const IDLE_SECONDS = 60;
const MAX_SEGMENT_MS = 2 * 60 * 1000;   // a tick runs every minute, so anything longer means we missed a sleep
const SYNC_EVERY_MIN = 5;
const KEEP_DAYS = 7;

chrome.idle.setDetectionInterval(IDLE_SECONDS);

// Create alarms only if missing — re-creating on every worker start would keep resetting the sync timer.
(async () => {
  if (!(await chrome.alarms.get('tick'))) chrome.alarms.create('tick', { periodInMinutes: 1 });
  if (!(await chrome.alarms.get('sync'))) chrome.alarms.create('sync', { periodInMinutes: SYNC_EVERY_MIN });
})();

// Serialize all updates so concurrent events can't double-count a segment.
let queue = Promise.resolve();
function enqueue(fn) {
  queue = queue.then(fn).catch(err => console.warn('[screen-time]', err));
  return queue;
}

/** Close the open segment (if any) and open one for what's in front right now. */
function refresh() {
  return enqueue(async () => {
    const now = Date.now();
    await closeSegment(now);
    const domain = await currentDomain();
    await chrome.storage.session.set({ segment: domain ? { domain, start: now } : null });
  });
}

async function closeSegment(now) {
  const { segment } = await chrome.storage.session.get('segment');
  if (!segment) return;
  const ms = Math.min(Math.max(0, now - segment.start), MAX_SEGMENT_MS);
  const seconds = Math.round(ms / 1000);
  if (seconds === 0) return;

  const day = localDate(new Date(now));
  const { totals = {} } = await chrome.storage.local.get('totals');
  totals[day] = totals[day] || {};
  totals[day][segment.domain] = (totals[day][segment.domain] || 0) + seconds;
  await chrome.storage.local.set({ totals });
}

/** The domain to charge time to, or null when nothing should be counted. */
async function currentDomain() {
  const win = await chrome.windows.getLastFocused().catch(() => null);
  if (!win || !win.focused) return null; // another app is in front

  const [tab] = await chrome.tabs.query({ active: true, windowId: win.id });
  if (!tab) return null;

  const idle = await chrome.idle.queryState(IDLE_SECONDS);
  if (idle === 'locked') return null;
  // No keyboard/mouse for a minute — still count it if the tab is playing sound (watching a video).
  if (idle === 'idle' && !tab.audible) return null;

  const domain = domainOf(tab.url);
  if (domain === 'youtube.com' && await isTechYoutube(tab.id)) return TECH_YOUTUBE;
  return domain;
}

// ── which YouTube account is signed in ─────────────────────────
// YouTube keeps an id for the signed-in account in its page config (ytcfg). We read it from the page,
// keep it only in this browser, and compare it with the accounts marked as "tech" in the popup.
// Switching accounts reloads the page, so reading it on every refresh is enough. If a read fails
// (page still loading), the last id seen in that tab is used.

/** The signed-in account id for a YouTube tab: '' when signed out, null when unknown. */
async function youtubeAccount(tabId) {
  const { ytAccounts = {} } = await chrome.storage.session.get('ytAccounts');
  try {
    const [res] = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        const cfg = window.ytcfg;
        const get = k => (cfg && typeof cfg.get === 'function' ? cfg.get(k) : cfg?.data_?.[k]);
        if (get('LOGGED_IN') === false) return '';
        return get('DATASYNC_ID') || get('DELEGATED_SESSION_ID') || null;
      },
    });
    const id = res?.result;
    if (typeof id === 'string') {
      if (ytAccounts[tabId] !== id) {
        ytAccounts[tabId] = id;
        await chrome.storage.session.set({ ytAccounts });
      }
      return id;
    }
  } catch { /* tab not ready or not scriptable */ }
  return ytAccounts[tabId] ?? null;
}

async function isTechYoutube(tabId) {
  const id = await youtubeAccount(tabId);
  if (!id) return false;
  const { techYoutubeAccounts = [] } = await chrome.storage.local.get('techYoutubeAccounts');
  return techYoutubeAccounts.includes(id);
}

/** For the popup: is the active tab YouTube, which account, and is it marked as tech. */
async function activeYoutubeInfo() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || domainOf(tab.url) !== 'youtube.com') return { onYoutube: false };
  const id = await youtubeAccount(tab.id);
  const { techYoutubeAccounts = [] } = await chrome.storage.local.get('techYoutubeAccounts');
  return { onYoutube: true, signedIn: !!id, known: id !== null, tech: !!id && techYoutubeAccounts.includes(id) };
}

async function setActiveYoutubeTech(tech) {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || domainOf(tab.url) !== 'youtube.com') return;
  const id = await youtubeAccount(tab.id);
  if (!id) return;
  const { techYoutubeAccounts = [] } = await chrome.storage.local.get('techYoutubeAccounts');
  const next = techYoutubeAccounts.filter(a => a !== id);
  if (tech) next.push(id);
  await chrome.storage.local.set({ techYoutubeAccounts: next });
}

// ── events that change what's in front ─────────────────────────
chrome.tabs.onActivated.addListener(refresh);
chrome.tabs.onUpdated.addListener((_id, change, tab) => {
  // 'complete' re-reads the YouTube account after a reload (that's what switching accounts does).
  const ytLoaded = change.status === 'complete' && domainOf(tab.url) === 'youtube.com';
  if (tab.active && (change.url || change.audible !== undefined || ytLoaded)) refresh();
});
chrome.tabs.onRemoved.addListener(async tabId => {
  const { ytAccounts = {} } = await chrome.storage.session.get('ytAccounts');
  if (tabId in ytAccounts) {
    delete ytAccounts[tabId];
    await chrome.storage.session.set({ ytAccounts });
  }
});
chrome.windows.onFocusChanged.addListener(refresh);
chrome.idle.onStateChanged.addListener(refresh);
chrome.runtime.onStartup.addListener(refresh);
chrome.runtime.onInstalled.addListener(refresh);

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === 'tick') refresh();
  if (alarm.name === 'sync') enqueue(sync);
});

// ── sync ───────────────────────────────────────────────────────
/** Send today's and yesterday's cumulative totals. Totals (not increments) make retries harmless. */
async function sync() {
  const { apiUrl = DEFAULT_API_URL, ingestKey = '', totals = {} } =
    await chrome.storage.local.get(['apiUrl', 'ingestKey', 'totals']);
  if (!ingestKey) {
    await setStatus(false, 'Set the ingest key in the extension options.');
    return;
  }

  const today = localDate();
  const yesterday = localDate(new Date(Date.now() - 86400000));
  const entries = [];
  for (const date of [yesterday, today]) {
    for (const [domain, seconds] of Object.entries(totals[date] || {})) {
      entries.push({ date, domain, seconds });
    }
  }

  try {
    const res = await fetch(`${apiUrl.replace(/\/+$/, '')}/screen-time/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Ingest-Key': ingestKey },
      body: JSON.stringify({ entries }),
    });
    if (res.status === 401) return setStatus(false, 'Ingest key rejected (401). Check the options.');
    if (!res.ok) return setStatus(false, `Server error ${res.status}`);
    await prune(totals);
    await setStatus(true, `Synced ${entries.length} site${entries.length === 1 ? '' : 's'}`);
  } catch (e) {
    await setStatus(false, `Network error: ${e.message}`);
  }
}

async function prune(totals) {
  const cutoff = localDate(new Date(Date.now() - KEEP_DAYS * 86400000));
  let changed = false;
  for (const day of Object.keys(totals)) {
    if (day < cutoff) { delete totals[day]; changed = true; }
  }
  if (changed) await chrome.storage.local.set({ totals });
}

function setStatus(ok, message) {
  return chrome.storage.local.set({ lastSync: { ok, message, at: Date.now() } });
}

// Popup/options can ask for an immediate flush + sync.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === 'sync-now') {
    refresh().then(() => enqueue(sync)).then(() => chrome.storage.local.get('lastSync')).then(r => reply(r.lastSync));
    return true; // async reply
  }
  if (msg?.type === 'youtube-info') {
    activeYoutubeInfo().then(reply, () => reply({ onYoutube: false }));
    return true;
  }
  if (msg?.type === 'youtube-set-tech') {
    // Close the running segment under the old name first, then switch.
    refresh()
      .then(() => setActiveYoutubeTech(!!msg.tech))
      .then(refresh)
      .then(activeYoutubeInfo)
      .then(reply, () => reply({ onYoutube: false }));
    return true;
  }
  if (msg?.type === 'flush') {
    refresh().then(() => reply(true));
    return true;
  }
});
