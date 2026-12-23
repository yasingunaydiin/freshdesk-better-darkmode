// Palette comes from themes.js
let P = THEMES.graphite;

// Only things that can't be set inline
const css = () => `
  html { color-scheme: dark; background: ${P.frame} !important; }
  * { transition: none !important; scrollbar-color: #55585c transparent !important; }
  ::placeholder { color: ${P.muted} !important; }
  [data-fdd-before]::before, [data-fdd-after]::after {
    background-color: ${P.border} !important; border-color: ${P.border} !important;
  }
`;
const SKIP = new Set(['IMG', 'VIDEO', 'CANVAS', 'IFRAME', 'SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD']);

const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const converted = new Map();

function rgba(value) {
  const m = value.match(/^rgba?\(([^)]+)\)/);
  if (m) return m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);
  if (!/^(color|oklab|oklch|lab|lch|hsl|hwb)\b/.test(value)) return null;
  if (!converted.has(value)) {
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = value;
    canvas.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    converted.set(value, [r, g, b, a / 255]);
  }
  return converted.get(value);
}

function parse(value) {
  const channels = value && rgba(value);
  if (!channels) return null;
  const [r, g, b, a = 1] = channels;
  if (a < 0.1) return null;
  const max = Math.max(r, g, b) / 255, min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2, d = max - min;
  let h = 0;
  if (d) {
    const [R, G, B] = [r / 255, g / 255, b / 255];
    h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h = Math.round((h * 60 + 360) % 360);
  }
  return { h, l, chroma: d };
}

const lightGrey = c => c && c.l > 0.6 && c.chroma < 0.25;

// A small icon whose own or wrapper's name mentions star / favourite
function isStar(el) {
  for (let node = el, i = 0; node && i < 3; node = node.parentElement, i++) {
    if (node.getBoundingClientRect().width > 40) return false;
    const names = ['class', 'data-test-id', 'aria-label', 'title', 'data-original-title']
      .map(a => node.getAttribute(a) || '').join(' ');
    if (/(^|[^a-z])(star(red)?|favou?rite)($|[^a-z])/i.test(names)) return true;
  }
  return false;
}

// Returns [property, value] pairs for one element
function read(el) {
  if (SKIP.has(el.tagName)) return null;
  const cs = getComputedStyle(el);
  const set = [], flags = [];
  if (/[1-9]/.test(cs.transitionDuration)) el.style.setProperty('transition', 'none', 'important');

  const bg = parse(cs.backgroundColor);
  if (bg && bg.l > 0.6) {
    const w = el.offsetWidth, h = el.offsetHeight;
    const avatar = w >= 20 && w <= 72 && Math.abs(w - h) < 3 && parseFloat(cs.borderTopLeftRadius) >= w / 3;
    const small = h > 0 && h <= 40 && w <= 260;
    if (bg.chroma > 0.06 && bg.l > 0.8) {
      const tag = !avatar && h > 0 && h <= 28 && w <= 220;
      const shade = avatar ? '45% 34%' : tag ? '70% 24%' : '35% 24%';
      set.push(['background-color', `hsl(${bg.h} ${shade})`]);
      if (avatar) set.push(['color', P.text]);
      if (tag) set.push(['color', `hsl(${bg.h} 100% 84%)`]);
    } else if (bg.chroma <= 0.06) {
      const color = avatar || (small && bg.l < 0.975) ? P.chip
        : bg.l > 0.985 ? P.surface : bg.l > 0.92 ? P.frame : P.chip;
      set.push(['background-color', color]);
    }
  }
  if (/gradient/.test(cs.backgroundImage) && !/url\(/.test(cs.backgroundImage)) {
    set.push(['background-image', 'none']);
  }

  const fg = parse(cs.color);
  if (fg && fg.l < 0.6 && !set.some(s => s[0] === 'color')) {
    if (fg.chroma < 0.35) set.push(['color', fg.l < 0.35 ? P.text : P.muted]);
    else if (fg.h > 190 && fg.h < 250) set.push(['color', P.link]);
    else set.push(['color', `hsl(${fg.h} 60% 70%)`]);
  }

  for (const side of ['top', 'right', 'bottom', 'left']) {
    if (parseFloat(cs.getPropertyValue(`border-${side}-width`)) &&
        lightGrey(parse(cs.getPropertyValue(`border-${side}-color`)))) {
      // outlined tags need a visible edge
      const outlineTag = el.offsetHeight <= 28 && el.offsetWidth <= 220 && el.textContent.trim();
      set.push([`border-${side}-color`, outlineTag ? '#7b8087' : P.border]);
    }
  }

  if (el instanceof SVGElement) {
    for (const prop of ['fill', 'stroke']) {
      const c = parse(cs.getPropertyValue(prop));
      if (c && c.l < 0.6 && c.chroma < 0.45) set.push([prop, P.muted]);
    }
  }
  if (el.type === 'checkbox' || el.type === 'radio') set.push(['color-scheme', 'dark']);

  if (isStar(el)) {
    for (const prop of ['color', 'fill']) {
      const i = set.findIndex(s => s[0] === prop);
      if (i >= 0) set.splice(i, 1);
      set.push([prop, '#f5a623']);
    }
  }

  // Thin divider elements (<hr> and 1px boxes)
  if (el.offsetHeight > 0 && el.offsetHeight <= 2 && el.offsetWidth > 40) {
    set.push(['background-color', P.border], ['border-color', P.border], ['opacity', '1']);
  }

  // Divider lines drawn with ::before / ::after
  for (const pseudo of ['before', 'after']) {
    const ps = getComputedStyle(el, '::' + pseudo);
    if (ps.content === 'none') continue;
    const thin = parseFloat(ps.height) <= 2 || parseFloat(ps.width) <= 2;
    if (thin && (lightGrey(parse(ps.backgroundColor)) || lightGrey(parse(ps.borderTopColor)))) {
      flags.push('data-fdd-' + pseudo);
    }
  }
  return { set, flags };
}

// Inline !important beats every Freshdesk stylesheet. Originals are kept for undo.
const originals = new WeakMap();

function reset(el) {
  const old = originals.get(el);
  if (!old) return;
  for (const [prop, value, priority, ours] of old) {
    // Leave it alone if Freshdesk has changed it since
    if (el.style.getPropertyValue(prop) !== ours) continue;
    el.style.setProperty(prop, value, priority);
  }
  originals.delete(el);
  el.removeAttribute('data-fdd-before');
  el.removeAttribute('data-fdd-after');
}

function write(el, result) {
  if (!result) return;
  const old = [];
  for (const [prop, value] of result.set) {
    const before = el.style.getPropertyValue(prop);
    const priority = el.style.getPropertyPriority(prop);
    el.style.setProperty(prop, value, 'important');
    old.push([prop, before, priority, el.style.getPropertyValue(prop)]);
  }
  result.flags.forEach(f => el.setAttribute(f, ''));
  if (old.length || result.flags.length) originals.set(el, old);
}

// Read everything with original colors, then write. No repaint in between.
function paint(els) {
  els.forEach(reset);
  const results = els.map(e => [e, read(e)]);
  results.forEach(([e, r]) => write(e, r));
}

const styles = new Map(); // one per root: document + shadow roots
let enabled = false, timer = null;

function addStyle(root) {
  if (styles.has(root)) return;
  const host = root === document ? document.documentElement : root;
  const style = document.createElement('style');
  style.textContent = css();
  host.append(style);
  styles.set(root, style);
  observer.observe(host, {
    subtree: true, childList: true, attributes: true, attributeFilter: ['class']
  });
}

function collect(root, out) {
  addStyle(root);
  for (const el of root.querySelectorAll('*')) {
    out.push(el);
    if (el.shadowRoot) collect(el.shadowRoot, out);
  }
  return out;
}

function scan() {
  clearTimeout(timer);
  timer = null;
  if (enabled && document.body) paint(collect(document, []));
}

function schedule() {
  if (enabled && !timer) timer = setTimeout(scan, 100);
}

// Small changes (popups, hovers) are painted right away; big ones wait for scan()
function paintNow(roots) {
  const els = new Set();
  for (const root of roots) {
    if (!root.isConnected || SKIP.has(root.tagName)) continue;
    if (root.getElementsByTagName('*').length > 600) continue;
    els.add(root);
    root.querySelectorAll('*').forEach(e => els.add(e));
    if (root.shadowRoot) collect(root.shadowRoot, []).forEach(e => els.add(e));
  }
  if (els.size) paint([...els]);
}

const observer = new MutationObserver(list => {
  if (!enabled || !document.body) return;
  const roots = new Set();
  for (const m of list) {
    if (m.type === 'attributes') roots.add(m.target);
    else m.addedNodes.forEach(n => n.nodeType === 1 && roots.add(n));
  }
  paintNow(roots);
  schedule();
});

function setEnabled(on) {
  enabled = on;
  if (on) {
    addStyle(document);
    schedule();
  } else {
    observer.disconnect();
    clearTimeout(timer);
    timer = null;
    for (const [root, style] of styles) {
      style.remove();
      root.querySelectorAll('*').forEach(reset);
    }
    styles.clear();
  }
}

// Hover colors don't change the DOM, so repaint the hovered row before it is drawn.
// The highlight often sits a few levels above what the mouse touches.
function repaintHover(el) {
  if (!enabled || !(el instanceof Element)) return;
  const els = new Set();
  let top = el;
  for (let node = el, i = 0; node && node !== document.body && i < 7; node = node.parentElement, i++) {
    els.add(node);
    if (node.getElementsByTagName('*').length <= 80) top = node;
  }
  top.querySelectorAll('*').forEach(e => els.add(e));
  paint([...els]);
}
document.addEventListener('mouseover', e => repaintHover(e.composedPath()[0]), { passive: true });
document.addEventListener('mouseout', e => {
  // the row we just left still has its hover color
  repaintHover(e.composedPath()[0]);
  schedule();
}, { passive: true });
// Late stylesheets, and a slow safety net
document.addEventListener('load', schedule, true);
document.addEventListener('DOMContentLoaded', schedule);
setInterval(() => document.visibilityState === 'visible' && schedule(), 2000);

function apply({ enabled: on = true, theme = 'graphite' }) {
  setEnabled(false); // restore originals before switching palette
  P = THEMES[theme] || THEMES.graphite;
  if (on) setEnabled(true);
}
const load = () => chrome.storage.local.get(['enabled', 'theme']).then(apply);
load();
chrome.storage.onChanged.addListener(load);
