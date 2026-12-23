const list = document.getElementById('list');
const off = document.getElementById('off');

function preview(t) {
  const card = `<div class="card" style="background:${t.surface};border-color:${t.border}">
    <span class="tag" style="background:${t.chip}">New</span><span style="color:${t.link}">#1234</span>
    <div style="color:${t.text}"><b>Example ticket</b></div>
    <div style="color:${t.muted}">Customer responded</div></div>`;
  return `<div class="pv" style="background:${t.frame}"><div class="rail" style="border-right:1px solid ${t.border}"></div>
    <div class="body">${card}${card}</div></div>`;
}

for (const [key, t] of Object.entries(THEMES)) {
  const button = document.createElement('button');
  button.dataset.theme = key;
  button.innerHTML = preview(t) + t.name;
  button.onclick = () => save({ theme: key, enabled: true });
  list.append(button);
}
off.onclick = () => save({ enabled: false });

async function save(values) {
  await chrome.storage.local.set(values);
  show();
}

async function show() {
  const { enabled = true, theme = 'graphite' } = await chrome.storage.local.get(['enabled', 'theme']);
  for (const b of list.children) b.setAttribute('aria-pressed', enabled && b.dataset.theme === theme);
  off.setAttribute('aria-pressed', !enabled);
  chrome.action.setBadgeText({ text: enabled ? '' : 'off' });
}
show();

// Helpdesks on their own domain: ask for access to just that site
const site = document.getElementById('site');
chrome.tabs.query({ active: true, currentWindow: true }, async ([tab]) => {
  if (!tab?.url?.startsWith('https://')) return;
  const url = new URL(tab.url);
  if (/\.(freshdesk|myfreshworks)\.com$/.test(url.hostname)) return;
  const origins = [`https://${url.hostname}/*`];
  if (await chrome.permissions.contains({ origins })) return;
  site.textContent = `Use on ${url.hostname}`;
  site.hidden = false;
  site.onclick = () => chrome.permissions.request({ origins });
});
