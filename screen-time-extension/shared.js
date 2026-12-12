// Helpers shared by the service worker, popup and options page.

export const DEFAULT_API_URL = 'https://mostafadarwesh.com/api';

/** Same defaults as ScreenTimeService on the backend; only used for the popup's "wasted" number. */
export const WASTE_DOMAINS = [
  'youtube.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'reddit.com',
  'tiktok.com', 'netflix.com', 'twitch.tv', '9gag.com',
];

/** YouTube time on an account marked as "tech" in the popup is recorded under this name, not youtube.com. */
export const TECH_YOUTUBE = 'tech.youtube.com';

export function isWaste(domain) {
  if (domain === TECH_YOUTUBE) return false;
  return WASTE_DOMAINS.some(d => domain === d || domain.endsWith('.' + d));
}

/** YYYY-MM-DD in the laptop's local timezone. */
export function localDate(d = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** "https://www.youtube.com/watch?v=x" → "youtube.com"; null for pages we don't track. */
export function domainOf(url) {
  if (!url) return null;
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null; // chrome://, about:, file:, extensions
  let host = u.hostname.toLowerCase();
  if (host.startsWith('www.')) host = host.slice(4);
  if (host.startsWith('m.') && host.indexOf('.', 2) > 0) host = host.slice(2);
  if (u.port && (host === 'localhost' || host === '127.0.0.1')) host += ':' + u.port;
  return host || null;
}

/** Friendlier name for the popup. */
export function siteLabel(domain) {
  return domain === TECH_YOUTUBE ? 'YouTube (tech account)' : domain;
}

export function formatDuration(seconds) {
  const mins = Math.round(seconds / 60);
  if (seconds > 0 && mins === 0) return '<1m';
  const h = Math.floor(mins / 60);
  return h > 0 ? `${h}h ${mins % 60}m` : `${mins}m`;
}
