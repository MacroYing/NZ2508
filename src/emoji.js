/**
 * Apple-style emoji, rendered from the emoji-datasource-apple sprite sheet.
 * Text stays as plain Unicode in the data layer; only rendering swaps in spans.
 */
const FE0F = '\uFE0F';
const INDEX_VERSION = '2';
const state = {
  loaded: false,
  items: [],
  categories: [],
  index: new Map(),
  lookup: new Map(),
  byCategory: new Map(),
  pattern: null,
  sprite: 'emoji-sprite.webp',
  cols: 64,
};

const ESCAPE_RE = /[.*+?^${}()|[\]\\]/g;
const escapeRegex = (value) => value.replace(ESCAPE_RE, '\\$&');
const HTML_ESCAPE_RE = /[&<>"']/g;
const HTML_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHTML(value) {
  return String(value ?? '').replace(HTML_ESCAPE_RE, (char) => HTML_ESCAPES[char]);
}
export function escapeAttr(value) {
  return escapeHTML(value).replace(/`/g, '&#96;');
}

let loadingPromise = null;
const mirrorRefreshers = new Map();
let mirrorRefreshBound = false;
let measureNode = null;
const measureCache = new Map();

export function loadEmoji() {
  if (loadingPromise) return loadingPromise;
  loadingPromise = fetch(`/emoji/emoji-index.json?v=${INDEX_VERSION}`, { cache: 'no-cache' })
    .then((response) => {
      if (!response.ok) throw new Error('Emoji index request failed');
      return response.json();
    })
    .then((data) => {
      state.items = Array.isArray(data.items) ? data.items : [];
      state.categories = Array.isArray(data.categories) ? data.categories : [];
      state.cols = Number(data.cols) || 64;
      state.sprite = data.sprite || 'emoji-sprite.webp';
      const keys = new Map();
      state.items.forEach((item, index) => {
        if (!Number.isInteger(item.cell)) item.cell = index;
        state.index.set(item.cell, index);
        const bucket = state.byCategory.get(item.category) || [];
        bucket.push(item);
        state.byCategory.set(item.category, bucket);
        for (const rawKey of item.keys || []) {
          if (!rawKey) continue;
          if (!keys.has(rawKey)) {
            keys.set(rawKey, index);
            state.lookup.set(rawKey, item);
          }
          const stripped = rawKey.split(FE0F).join('');
          if (stripped && !keys.has(stripped)) {
            keys.set(stripped, index);
            state.lookup.set(stripped, item);
          }
        }
      });
      const sorted = [...keys.keys()].sort((a, b) => b.length - a.length || (a < b ? -1 : 1));
      state.pattern = new RegExp(sorted.map(escapeRegex).join('|'), 'gu');
      state.loaded = true;
      return state;
    })
    .catch(() => {
      state.loaded = false;
      return state;
    });
  return loadingPromise;
}

export function isEmojiLoaded() {
  return state.loaded;
}

export function emojiCategories() {
  return state.categories.filter((name) => name !== 'Component');
}

export function emojiItems(category) {
  return state.byCategory.get(category) || [];
}

export function emojiCoordinates(item) {
  const cell = Number.isInteger(item?.cell) ? item.cell : 0;
  const col = ((cell % state.cols) + state.cols) % state.cols;
  const row = Math.floor(cell / state.cols);
  return {
    x: state.cols > 1 ? (col / (state.cols - 1)) * 100 : 0,
    y: state.cols > 1 ? (row / (state.cols - 1)) * 100 : 0,
  };
}

export function emojiSpanForItem(item) {
  if (!item) return document.createTextNode('');
  const span = document.createElement('span');
  span.className = 'emoji';
  span.setAttribute('role', 'img');
  span.setAttribute('aria-label', item.name);
  const { x, y } = emojiCoordinates(item);
  span.style.setProperty('--emoji-x', x.toFixed(3) + '%');
  span.style.setProperty('--emoji-y', y.toFixed(3) + '%');
  span.style.setProperty('--emoji-sprite', `url("/emoji/${state.sprite}")`);
  return span;
}

function findItem(key) {
  return state.lookup.get(key) || state.lookup.get(key.split(FE0F).join('')) || null;
}

function emojiFragment(text) {
  const fragment = document.createDocumentFragment();
  if (!state.pattern) {
    fragment.appendChild(document.createTextNode(text));
    return fragment;
  }
  state.pattern.lastIndex = 0;
  let last = 0;
  let match;
  while ((match = state.pattern.exec(text))) {
    if (match.index > last) fragment.appendChild(document.createTextNode(text.slice(last, match.index)));
    const item = findItem(match[0]);
    fragment.appendChild(item ? emojiSpanForItem(item) : document.createTextNode(match[0]));
    last = match.index + match[0].length;
    if (match[0].length === 0) state.pattern.lastIndex += 1;
  }
  if (last < text.length) fragment.appendChild(document.createTextNode(text.slice(last)));
  return fragment;
}

/**
 * Escape + convert emoji sequences to sprite spans (safe for innerHTML).
 * `measure`, when supplied, returns the native advance of a matched sequence in em.
 */
export function emojiHTML(value, { measure = null } = {}) {
  const text = String(value ?? '');
  if (!state.loaded || !state.pattern) return escapeHTML(text);
  return escapeHTML(text).replace(state.pattern, (match) => {
    const item = findItem(match);
    if (!item) return escapeHTML(match);
    const { x, y } = emojiCoordinates(item);
    const advance = typeof measure === 'function' ? measure(match) : null;
    const width = Number.isFinite(advance) && advance > 0 ? `--emoji-w:${advance.toFixed(4)}em;` : '';
    return `<span class="emoji" role="img" aria-label="${escapeAttr(item.name)}" style="--emoji-x:${x.toFixed(3)}%;--emoji-y:${y.toFixed(3)}%;${width}--emoji-sprite:url(&quot;/emoji/${state.sprite}&quot;)"></span>`;
  });
}

const SKIP_SELECTOR = 'script, style, textarea, pre, code, .emoji, .no-emoji, [contenteditable="true"]';

/** Decorate every plain text node below root (skips code/pre and form controls). */
export function decorateEmoji(root) {
  if (!root || !state.loaded) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !/\p{Extended_Pictographic}/u.test(node.nodeValue)) return NodeFilter.FILTER_REJECT;
      if (node.parentElement && node.parentElement.closest(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const parent = node.parentNode;
    if (!parent) continue;
    parent.replaceChild(emojiFragment(node.nodeValue), node);
  }
}

function fontSpecForInput(input) {
  if (!input || !input.isConnected) return null;
  const cs = getComputedStyle(input);
  const size = parseFloat(cs.fontSize) || 14;
  const spec = {
    family: cs.fontFamily,
    weight: cs.fontWeight || '400',
    style: cs.fontStyle || 'normal',
    stretch: cs.fontStretch || 'normal',
    variant: cs.fontVariant || 'normal',
    kerning: cs.fontKerning || 'auto',
    features: cs.fontFeatureSettings || 'normal',
    size,
    letterSpacing: cs.letterSpacing || 'normal',
  };
  spec.key = [spec.family, spec.weight, spec.style, spec.stretch, spec.variant, spec.kerning, spec.features, spec.size, spec.letterSpacing].join('|');
  return spec;
}

/**
 * The transparent input draws emoji with the platform fallback font, so each
 * sequence can have a different advance. Measure that exact advance and express
 * it relative to the input font size, keeping the mirror aligned at every size.
 */
function measureEmojiAdvance(text, spec) {
  if (!spec || !document.body) return null;
  const key = `${spec.key}|${text}`;
  if (measureCache.has(key)) return measureCache.get(key);
  if (!measureNode) {
    measureNode = document.createElement('span');
    measureNode.id = 'emoji-native-measure';
    measureNode.setAttribute('aria-hidden', 'true');
    measureNode.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none;white-space:pre;line-height:1;';
    document.body.appendChild(measureNode);
  }
  measureNode.style.fontFamily = spec.family;
  measureNode.style.fontWeight = spec.weight;
  measureNode.style.fontStyle = spec.style;
  measureNode.style.fontStretch = spec.stretch;
  measureNode.style.fontVariant = spec.variant;
  measureNode.style.fontKerning = spec.kerning;
  measureNode.style.fontFeatureSettings = spec.features;
  measureNode.style.fontSize = `${spec.size}px`;
  measureNode.style.letterSpacing = spec.letterSpacing;
  measureNode.textContent = text;
  const width = measureNode.getBoundingClientRect().width;
  const advance = Number.isFinite(width) && width > 0 ? width / spec.size : null;
  measureCache.set(key, advance);
  return advance;
}

function refreshMirrors() {
  for (const [input, refresh] of mirrorRefreshers) {
    if (!input.isConnected) {
      mirrorRefreshers.delete(input);
      continue;
    }
    refresh();
  }
}

function bindMirrorRefresh() {
  if (mirrorRefreshBound) return;
  mirrorRefreshBound = true;
  window.addEventListener('resize', refreshMirrors, { passive: true });
  if (document.fonts?.ready) document.fonts.ready.then(refreshMirrors).catch(() => {});
}

/** Keep a transparent native input's visible mirror in sync (works for input/textarea). */
export function bindEmojiInput(input, mirror, { multiline = false } = {}) {
  const inner = mirror.querySelector('.emoji-mirror__inner') || mirror;
  let scheduled = 0;
  const update = () => {
    const spec = fontSpecForInput(input);
    const measure = spec ? (match) => measureEmojiAdvance(match, spec) : null;
    inner.innerHTML = emojiHTML(input.value || '', { measure }) || (input.value ? '' : '');
    if (multiline) {
      inner.style.transform = `translateY(${-input.scrollTop}px)`;
    } else {
      inner.style.transform = `translateX(${-input.scrollLeft}px)`;
    }
    input.dataset.empty = input.value ? 'false' : 'true';
    mirror.dataset.empty = input.value ? 'false' : 'true';
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = requestAnimationFrame(() => {
      scheduled = 0;
      if (input.isConnected) update();
    });
  };
  input.addEventListener('input', update);
  input.addEventListener('scroll', update);
  input.addEventListener('change', update);
  input.addEventListener('focus', schedule);
  mirrorRefreshers.set(input, update);
  bindMirrorRefresh();
  update();
  // Form fields are usually bound before they are mounted, so measured widths
  // become available one frame after the field enters the document.
  schedule();
  return { update, inner };
}

export function insertAtCursor(input, text) {
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  input.value = input.value.slice(0, start) + text + input.value.slice(end);
  const caret = start + text.length;
  input.setSelectionRange(caret, caret);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.focus();
}
