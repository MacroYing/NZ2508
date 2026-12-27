import { marked } from 'marked';
import DOMPurify from 'dompurify';

marked.setOptions({ gfm: true, breaks: true });

const SANITIZE_OPTIONS = {
  FORBID_TAGS: [
    'img', 'picture', 'source', 'video', 'audio', 'iframe', 'object', 'embed', 'canvas',
    'svg', 'math', 'style', 'form', 'input', 'button', 'select', 'option', 'textarea',
  ],
  FORBID_ATTR: ['style', 'id', 'name', 'tabindex'],
};

let hookInstalled = false;
function installHook() {
  if (hookInstalled) return;
  hookInstalled = true;
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName !== 'A') return;
    const href = node.getAttribute('href') || '';
    if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer nofollow');
    } else if (!href.startsWith('#')) {
      node.removeAttribute('href');
    }
  });
}

/** Render Markdown to sanitized HTML. Does NOT decorate emoji — caller must call decorateEmoji(). */
export function renderMarkdown(text) {
  installHook();
  const raw = marked.parse(String(text ?? ''), { gfm: true, breaks: true, async: false });
  return DOMPurify.sanitize(raw, SANITIZE_OPTIONS);
}

/** Plain-text preview of Markdown for compact surfaces such as <title> or aria labels. */
export function markdownToPlainText(text) {
  installHook();
  const raw = marked.parse(String(text ?? ''), { gfm: true, breaks: true, async: false });
  const holder = document.createElement('div');
  holder.innerHTML = DOMPurify.sanitize(raw, SANITIZE_OPTIONS);
  return (holder.textContent || '').replace(/\s+/g, ' ').trim();
}
