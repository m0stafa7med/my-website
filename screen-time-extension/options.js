import { DEFAULT_API_URL } from './shared.js';

const $ = id => document.getElementById(id);
const { apiUrl = DEFAULT_API_URL, ingestKey = '', lastSync } =
  await chrome.storage.local.get(['apiUrl', 'ingestKey', 'lastSync']);
$('apiUrl').value = apiUrl;
$('ingestKey').value = ingestKey;
showStatus(lastSync);

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  await chrome.storage.local.set({ apiUrl: $('apiUrl').value.trim(), ingestKey: $('ingestKey').value.trim() });
  $('status').textContent = 'Saved.';
});

$('syncNow').addEventListener('click', async () => {
  $('status').textContent = 'Syncing…';
  showStatus(await chrome.runtime.sendMessage({ type: 'sync-now' }));
});

function showStatus(s) {
  if (!s) return;
  $('status').textContent = `${s.ok ? '✓' : '⚠'} ${s.message} — ${new Date(s.at).toLocaleTimeString()}`;
}
