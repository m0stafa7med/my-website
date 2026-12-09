import { formatDuration, isWaste, localDate } from './shared.js';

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
  name.textContent = domain;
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
