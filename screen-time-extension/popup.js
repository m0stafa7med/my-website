import { formatDuration, isWaste, localDate, siteLabel } from './shared.js';

// Flush the open segment first so the numbers include the last few seconds.
await chrome.runtime.sendMessage({ type: 'flush' }).catch(() => {});

const { totals = {}, lastSync } = await chrome.storage.local.get(['totals', 'lastSync']);
const today = Object.entries(totals[localDate()] || {}).sort((a, b) => b[1] - a[1]);

const total = today.reduce((s, [, sec]) => s + sec, 0);
const waste = today.filter(([d]) => isWaste(d)).reduce((s, [, sec]) => s + sec, 0);
document.getElementById('total').textContent = formatDuration(total);
document.getElementById('waste').textContent = formatDuration(waste);

const list = document.getElementById('sites');
document.getElementById('empty').hidden = today.length > 0;
for (const [domain, seconds] of today.slice(0, 5)) {
  const li = document.createElement('li');
  li.className = isWaste(domain) ? 'waste' : '';
  const name = document.createElement('span');
  name.className = 'domain';
  name.textContent = siteLabel(domain);
  const time = document.createElement('span');
  time.className = 'time';
  time.textContent = formatDuration(seconds);
  li.append(name, time);
  list.append(li);
}

if (lastSync) {
  const mins = Math.round((Date.now() - lastSync.at) / 60000);
  document.getElementById('status').textContent =
    (lastSync.ok ? '✓ Synced ' : '⚠ ') + (lastSync.ok ? (mins < 1 ? 'just now' : `${mins}m ago`) : lastSync.message);
}

// ── YouTube: mark the signed-in account as "tech" so its time counts as productive ──
const yt = document.getElementById('yt');
const ytText = document.getElementById('ytText');
const ytToggle = document.getElementById('ytToggle');

function showYoutube(info) {
  yt.hidden = !info?.onYoutube;
  if (!info?.onYoutube) return;
  yt.classList.toggle('tech', !!info.tech);
  if (!info.signedIn) {
    ytText.textContent = info.known ? 'YouTube: signed out' : 'YouTube: account not detected yet. Reload the page.';
    ytToggle.hidden = true;
    return;
  }
  ytToggle.hidden = false;
  ytText.textContent = info.tech ? 'This YouTube account: tech (productive)' : 'This YouTube account counts as waste';
  ytToggle.textContent = info.tech ? 'Unmark' : 'Mark as tech';
  ytToggle.dataset.tech = info.tech ? '1' : '';
}

ytToggle.addEventListener('click', async () => {
  ytToggle.disabled = true;
  showYoutube(await chrome.runtime.sendMessage({ type: 'youtube-set-tech', tech: !ytToggle.dataset.tech }).catch(() => null));
  ytToggle.disabled = false;
});

showYoutube(await chrome.runtime.sendMessage({ type: 'youtube-info' }).catch(() => null));
