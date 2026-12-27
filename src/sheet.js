import { icon } from './icons.js';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'textarea:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

let layer;
let sheet;
let body;
let labelEl;
let closeButton;
let lastFocus = null;
let onCloseCallback = null;
let isOpen = false;
let closeTimer = 0;
let inertElements = [];

function inertTargets() {
  return [document.getElementById('nav'), document.getElementById('top'), document.querySelector('.footer')].filter(Boolean);
}

function setBackgroundInert(value) {
  if (value) {
    inertElements = inertTargets();
    for (const element of inertElements) element.setAttribute('inert', '');
  } else {
    for (const element of inertElements) element.removeAttribute('inert');
    inertElements = [];
  }
}

function focusableInSheet() {
  return Array.from(sheet.querySelectorAll(FOCUSABLE)).filter((element) => {
    if (element.hasAttribute('hidden')) return false;
    if (element.getAttribute('aria-hidden') === 'true') return false;
    return element.getClientRects().length > 0;
  });
}

function handleKeydown(event) {
  if (!isOpen) return;
  if (event.key === 'Escape') {
    if (event.defaultPrevented) return;
    event.preventDefault();
    closeSheet();
    return;
  }
  if (event.key !== 'Tab') return;
  const items = focusableInSheet();
  if (!items.length) {
    event.preventDefault();
    sheet.focus();
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && (document.activeElement === first || document.activeElement === sheet)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function initSheet() {
  layer = document.getElementById('sheetLayer');
  sheet = document.getElementById('sheet');
  body = document.getElementById('sheetBody');
  labelEl = document.getElementById('sheetLabel');
  closeButton = document.getElementById('sheetClose');
  if (!layer || !sheet || !body) return;

  closeButton.innerHTML = icon('close');
  closeButton.addEventListener('click', () => closeSheet());
  layer.querySelector('[data-dismiss-sheet]')?.addEventListener('click', () => closeSheet());
  document.addEventListener('keydown', handleKeydown);
}

export function getSheetBody() {
  return body;
}

export function setSheetLabel(label) {
  if (labelEl) labelEl.textContent = label;
}

export function openSheet({ label = '新年留言', onClose = null } = {}) {
  if (!layer) return;
  clearTimeout(closeTimer);
  if (lastFocus === null || !isOpen) lastFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  setSheetLabel(label);
  body.innerHTML = '';
  onCloseCallback = onClose;
  isOpen = true;
  layer.hidden = false;
  document.body.classList.add('sheet-open');
  setBackgroundInert(true);
  // Double rAF ensures the initial hidden state is painted before transitions start.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (isOpen) layer.classList.add('is-open');
    });
  });
  window.setTimeout(() => {
    if (!isOpen || sheet.contains(document.activeElement)) return;
    const firstField = Array.from(body.querySelectorAll(FOCUSABLE)).find((element) => {
      if (element.hasAttribute('disabled') || element.getAttribute('aria-hidden') === 'true') return false;
      return element.getClientRects().length > 0;
    });
    (firstField || sheet).focus({ preventScroll: true });
  }, 60);
}

export function closeSheet() {
  if (!isOpen || !layer) return;
  isOpen = false;
  layer.classList.remove('is-open');
  document.body.classList.remove('sheet-open');
  setBackgroundInert(false);
  const callback = onCloseCallback;
  onCloseCallback = null;
  if (lastFocus && typeof lastFocus.focus === 'function') {
    try {
      lastFocus.focus({ preventScroll: true });
    } catch {
      // Ignore focus errors on detached triggers.
    }
  }
  lastFocus = null;
  clearTimeout(closeTimer);
  closeTimer = window.setTimeout(() => {
    layer.hidden = true;
    if (!isOpen) body.innerHTML = '';
  }, 320);
  if (callback) callback();
}

export function isSheetOpen() {
  return isOpen;
}
