import { icon } from './icons.js';

const THEME_KEY = 'nz2508-theme';
const clamp01 = (value) => Math.min(1, Math.max(0, value));
const smoothstep = (a, b, value) => {
  const t = clamp01((value - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function systemPrefersDark() {
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readStoredTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Storage can be unavailable in private browsing; fall back to the system preference.
  }
  return null;
}

export function initNav() {
  const root = document.documentElement;
  const nav = document.getElementById('nav');
  const themeToggle = document.getElementById('themeToggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const heroTitle = document.getElementById('pageTitle');
  const heroSubtitle = document.getElementById('heroSubtitle');
  const navTitleWrap = document.getElementById('navTitleWrap');
  const navTitle = document.getElementById('navTitle');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  themeToggle.innerHTML = `
    <span class="theme-toggle__face theme-toggle__face--sun">${icon('sun')}</span>
    <span class="theme-toggle__face theme-toggle__face--moon">${icon('moon')}</span>
  `;

  let theme = readStoredTheme() || root.dataset.theme || (systemPrefersDark() ? 'dark' : 'light');

  function applyTheme(nextTheme, { persist = true } = {}) {
    theme = nextTheme === 'light' ? 'light' : 'dark';
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, theme);
      } catch {
        // Ignore storage failures; the theme still applies for this page view.
      }
    }
    const nextLabel = theme === 'dark' ? '切换到亮色模式' : '切换到暗色模式';
    themeToggle.setAttribute('aria-label', nextLabel);
    themeToggle.setAttribute('title', nextLabel);
    themeToggle.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#150c0b' : '#fff7eb');
    document.dispatchEvent(new CustomEvent('nz:themechange', { detail: { theme } }));
  }

  applyTheme(theme, { persist: false });

  themeToggle.addEventListener('click', () => {
    applyTheme(theme === 'dark' ? 'light' : 'dark');
  });

  if (window.matchMedia) {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemChange = (event) => {
      if (!readStoredTheme()) applyTheme(event.matches ? 'dark' : 'light', { persist: false });
    };
    if (typeof media.addEventListener === 'function') media.addEventListener('change', onSystemChange);
    else if (typeof media.addListener === 'function') media.addListener(onSystemChange);
  }

  // ---- iOS-style large-title handoff ----------------------------------------------
  // The large title stays in document flow and scrolls under the fixed bar, exactly like
  // UIKit's large title. There is no flying clone and no scaling: the compact title only
  // crossfades in as the large title passes behind the bar.
  let geometry = null;
  let raf = 0;
  let lastReduced = reducedMotion.matches;

  function refreshGeometry() {
    if (!heroTitle || !navTitle) return;
    const heroRect = heroTitle.getBoundingClientRect();
    const navRect = nav.getBoundingClientRect();
    const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
    const heroAbsTop = heroRect.top + scrollY;
    const navBottom = navRect.bottom;
    // The title starts disappearing under the bar at enterAt and is fully covered at
    // settleAt. Crossfade begins a little earlier so the compact title is already present
    // when the large title reaches the bar, without any horizontal travel.
    const enterAt = Math.max(0, heroAbsTop - navBottom);
    const settleAt = Math.max(enterAt + 1, heroAbsTop + heroRect.height - navBottom);
    const startAt = Math.max(8, enterAt - 18);
    geometry = {
      heroAbsTop: heroAbsTop,
      heroHeight: heroRect.height,
      navBottom,
      startAt,
      settleAt,
      span: Math.max(1, settleAt - startAt),
    };
  }

  function setTitleState(scrollY) {
    if (!heroTitle || !navTitleWrap || !navTitle) return;
    if (!geometry) refreshGeometry();
    if (!geometry) return;
    const p = clamp01((scrollY - geometry.startAt) / geometry.span);
    const titleOpacity = lastReduced ? (p >= 1 ? 1 : 0) : smoothstep(0, 1, p);
    navTitleWrap.style.opacity = titleOpacity.toFixed(3);
    navTitleWrap.style.transform =
      titleOpacity >= 0.999 ? 'none' : `translateY(${((1 - titleOpacity) * 3).toFixed(2)}px)`;
  }

  function update() {
    raf = 0;
    if (!nav) return;
    if (!geometry) refreshGeometry();
    const scrollY = Math.max(0, window.scrollY || document.documentElement.scrollTop || 0);
    // iOS shows the bar material as soon as content starts moving under it. Reaching full
    // strength in the first few pixels keeps the large title covered as it slides behind.
    const blurProgress = smoothstep(0, 32, scrollY);
    nav.style.setProperty('--nav-progress', blurProgress.toFixed(3));
    setTitleState(scrollY);
    if (heroSubtitle) {
      const p = geometry ? clamp01((scrollY - geometry.startAt) / geometry.span) : 0;
      const sub = lastReduced ? (p >= 1 ? 0 : 1) : 1 - smoothstep(0, 1, p);
      heroSubtitle.style.opacity = sub.toFixed(3);
    }
  }

  function requestUpdate() {
    if (raf) return;
    raf = requestAnimationFrame(update);
  }

  refreshGeometry();
  update();
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', () => {
    refreshGeometry();
    requestUpdate();
  }, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => {
    refreshGeometry();
    requestUpdate();
  });
  if (typeof reducedMotion.addEventListener === 'function') {
    reducedMotion.addEventListener('change', (event) => {
      lastReduced = event.matches;
      refreshGeometry();
      requestUpdate();
    });
  }
  // Theme changes do not alter geometry, but fonts may still be loading; re-measure once ready.
  document.addEventListener('nz:themechange', () => requestUpdate());
  window.addEventListener('load', () => {
    refreshGeometry();
    requestUpdate();
  });
}
