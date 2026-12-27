import './styles.css';
import { icon } from './icons.js';
import { initNav } from './nav.js';
import { initSheet } from './sheet.js';
import { initSubmit } from './submit.js';
import { initWall } from './wall.js';
import { loadEmoji } from './emoji.js';

/**
 * Turn every static `data-icon="name"` placeholder into a Fluent (WinUI 3 style)
 * inline SVG. Doing this before controls are wired means the bottom sheet close
 * button and the nav theme toggle can keep their icons entirely in JS modules.
 */
function hydrateIcons() {
  document.querySelectorAll('[data-icon]').forEach((element) => {
    element.innerHTML = icon(element.dataset.icon || 'sparkleRegular');
  });
}

hydrateIcons();
initNav();
initSheet();
initSubmit();

// Wall cards and editors need the Apple emoji index present before their first
// paint, otherwise first-frame emoji would silently fall back to the system set.
loadEmoji().then(() => {
  initWall();
});
