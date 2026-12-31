/**
 * NZ2508 共享 Markdown 编辑器
 * 与留言墙的编辑器使用同一套 .md-editor 结构与样式（工具栏、编辑/预览切换、字数统计、快捷键），
 * 供悄悄话与管理台回复复用，首页由 wall-md-enhance.js 在原编辑器上补齐同样的工具。
 */

import { renderMarkdown } from '/shared/markdown.js';

export function wrapSelection(textarea, before, after, placeholder) {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  const selected = textarea.value.slice(start, end) || placeholder;
  textarea.value = textarea.value.slice(0, start) + before + selected + after + textarea.value.slice(end);
  const from = start + before.length;
  const to = from + selected.length;
  try {
    textarea.setSelectionRange(from, to);
  } catch (error) {
    /* 忽略 */
  }
  textarea.focus({ preventScroll: true });
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

export function transformLines(textarea, transform) {
  const value = textarea.value;
  const start = textarea.selectionStart ?? value.length;
  const end = textarea.selectionEnd ?? value.length;
  const lineStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  let lineEnd = value.indexOf('\n', end);
  if (lineEnd === -1) lineEnd = value.length;
  const head = value.slice(0, lineStart);
  const block = value.slice(lineStart, lineEnd);
  const tail = value.slice(lineEnd);
  const next = block
    .split('\n')
    .map((line, index) => transform(line, index))
    .join('\n');
  textarea.value = head + next + tail;
  const delta = next.length - block.length;
  try {
    textarea.setSelectionRange(Math.max(0, start + delta), Math.max(0, end + delta));
  } catch (error) {
    /* 忽略 */
  }
  textarea.focus({ preventScroll: true });
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

export function insertCodeBlock(textarea) {
  const value = textarea.value;
  const start = textarea.selectionStart ?? value.length;
  const end = textarea.selectionEnd ?? start;
  const selected = value.slice(start, end);
  const before = start === 0 || value[start - 1] === '\n' ? '' : '\n';
  const after = end === value.length || value[end] === '\n' ? '' : '\n';
  const snippet = `${before}\`\`\`\n${selected}\n\`\`\`${after}`;
  textarea.value = value.slice(0, start) + snippet + value.slice(end);
  const from = start + before.length + 4;
  try {
    textarea.setSelectionRange(from, from + selected.length);
  } catch (error) {
    /* 忽略 */
  }
  textarea.focus({ preventScroll: true });
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

export function applyFormat(textarea, format) {
  switch (format) {
    case 'bold':
      wrapSelection(textarea, '**', '**', '加粗文字');
      break;
    case 'italic':
      wrapSelection(textarea, '*', '*', '斜体文字');
      break;
    case 'strike':
      wrapSelection(textarea, '~~', '~~', '删除线文字');
      break;
    case 'heading':
      transformLines(textarea, (line) => (line.trim() ? `## ${line.replace(/^#{1,6}\s+/, '')}` : '## '));
      break;
    case 'list':
      transformLines(textarea, (line) => (line.trim() ? `- ${line.replace(/^[-*+]\s+/, '')}` : '- '));
      break;
    case 'olist':
      transformLines(textarea, (line, index) =>
        line.trim() ? `${index + 1}. ${line.replace(/^\d+[.)]\s+/, '')}` : `${index + 1}. `,
      );
      break;
    case 'quote':
      transformLines(textarea, (line) => (line.trim() ? `> ${line.replace(/^>\s?/, '')}` : '> '));
      break;
    case 'link':
      wrapSelection(textarea, '[', '](https://)', '链接文字');
      break;
    case 'code':
      wrapSelection(textarea, '`', '`', '代码');
      break;
    case 'codeblock':
      insertCodeBlock(textarea);
      break;
    default:
      break;
  }
}

const svg = (paths) =>
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const FORMAT_ICONS = {
  bold: svg('<path d="M7 5h6.2a3.4 3.4 0 0 1 0 6.8H7z"/><path d="M7 11.8h7a3.6 3.6 0 0 1 0 7.2H7z"/>'),
  italic: svg('<path d="M10 5h6M8 19h6M14.5 5l-4 14"/>'),
  strike: svg('<path d="M5 12h14"/><path d="M8.4 8.4A3.3 3.3 0 0 1 11.4 6h1.6a3 3 0 0 1 2.9 2.2"/><path d="M15.6 15.6A3.3 3.3 0 0 1 12.6 18h-1.6a3 3 0 0 1-2.9-2.2"/>'),
  heading: svg('<path d="M6 5v14M18 5v14M6 12h12"/>'),
  list: svg('<path d="M9.5 6H20M9.5 12H20M9.5 18H20"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" stroke-width="2.6"/>'),
  olist: svg('<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4.2 5.2 5.6 4.4v4M3.8 8.4h3.2M4 14.2c.2-.8 1.8-.9 1.8.2 0 .8-1.8 1.4-1.8 2.6h2.4"/>'),
  quote: svg('<path d="M5 7h4.5v4.8H5zM5 11.8C5 14.2 6 15.8 7.8 17M14.5 7H19v4.8h-4.5zM14.5 11.8c0 2.4 1 4 2.8 5.2"/>'),
  link: svg('<path d="M10.5 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M13.5 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  code: svg('<path d="m9 8-4 4 4 4M15 8l4 4-4 4"/>'),
  codeblock: svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m9.5 10-2 2 2 2M14.5 10l2 2-2 2"/>'),
};

const TOOLS = [
  ['bold', '加粗（Ctrl+B）', '加粗'],
  ['italic', '斜体（Ctrl+I）', '斜体'],
  ['strike', '删除线（Ctrl+Shift+X）', '删除线'],
  ['heading', '标题', '标题'],
  ['list', '无序列表', '列表'],
  ['olist', '有序列表', '有序列表'],
  ['quote', '引用', '引用'],
  ['link', '插入链接（Ctrl+K）', '链接'],
  ['code', '行内代码（Ctrl+E）', '代码'],
  ['codeblock', '代码块', '代码块'],
];

/**
 * 把一个已存在的 textarea 包装成 Markdown 编辑器。
 * textarea 元素本身会被保留（id、value、required 等不变），外部代码可以继续读写它的 value。
 */
export function createMarkdownEditor(options) {
  const {
    textarea,
    maxLength = 1000,
    minHeight = 132,
    compact = false,
    hint = '支持 Markdown',
    onChange = () => {},
  } = options;

  const root = document.createElement('div');
  root.className = compact ? 'md-editor md-editor--compact' : 'md-editor';

  const toolbarHtml = TOOLS.map(
    ([format, title, label]) =>
      `<button type="button" class="md-btn" data-lk-format="${format}" title="${title}" aria-label="${label}">${FORMAT_ICONS[format]}</button>`,
  ).join('');

  root.innerHTML = `
    <div class="md-toolbar" role="toolbar" aria-label="Markdown 编辑器工具栏">
      <div class="md-toolbar__group">${toolbarHtml}</div>
      <div class="md-toolbar__spacer"></div>
      <div class="md-tabs" role="group" aria-label="编辑与预览">
        <button type="button" class="md-tab" data-lk-mode="edit" aria-pressed="true">编辑</button>
        <button type="button" class="md-tab" data-lk-mode="preview" aria-pressed="false">预览</button>
      </div>
    </div>
    <div class="md-editor__surface">
      <div class="md-editor__edit" data-lk-edit></div>
      <div class="md-editor__preview markdown-body" data-lk-preview hidden></div>
    </div>
    <div class="md-editor__foot">
      <span class="md-editor__hint">${hint}</span>
      <span class="md-editor__count"><span data-lk-count>0</span> / ${maxLength}</span>
    </div>
  `;

  const editWrap = root.querySelector('[data-lk-edit]');
  const previewEl = root.querySelector('[data-lk-preview]');
  const countEl = root.querySelector('[data-lk-count]');

  textarea.className = 'md-input';
  textarea.spellcheck = false;
  textarea.setAttribute('autocapitalize', 'off');
  if (!textarea.getAttribute('rows')) textarea.rows = compact ? 4 : 6;
  textarea.style.minHeight = `${minHeight}px`;

  const parent = textarea.parentNode;
  parent.insertBefore(root, textarea);
  editWrap.appendChild(textarea);

  let mode = 'edit';
  let disabled = false;

  const resize = () => {
    if (mode !== 'edit' || !textarea.isConnected) return;
    const limit = Math.min(380, Math.round(window.innerHeight * 0.42));
    textarea.style.height = 'auto';
    const next = Math.min(Math.max(textarea.scrollHeight, minHeight), limit);
    textarea.style.height = `${next}px`;
  };

  const updateCount = () => {
    const length = Array.from(textarea.value).length;
    countEl.textContent = String(length);
    const countWrap = countEl.parentElement;
    if (countWrap) countWrap.classList.toggle('is-over', length > maxLength);
  };

  const setMode = (next) => {
    mode = next === 'preview' ? 'preview' : 'edit';
    root.querySelectorAll('[data-lk-mode]').forEach((btn) => {
      const active = btn.dataset.lkMode === mode;
      btn.setAttribute('aria-pressed', String(active));
      btn.classList.toggle('is-active', active);
    });
    if (mode === 'preview') {
      previewEl.innerHTML = renderMarkdown(textarea.value);
      editWrap.hidden = true;
      previewEl.hidden = false;
    } else {
      editWrap.hidden = false;
      previewEl.hidden = true;
      requestAnimationFrame(() => {
        resize();
        textarea.focus({ preventScroll: true });
      });
    }
  };

  const handleInput = () => {
    updateCount();
    resize();
    if (mode === 'preview') previewEl.innerHTML = renderMarkdown(textarea.value);
    onChange(textarea.value);
  };

  const handleKeydown = (event) => {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === 'b') {
      event.preventDefault();
      applyFormat(textarea, 'bold');
    } else if (key === 'i') {
      event.preventDefault();
      applyFormat(textarea, 'italic');
    } else if (key === 'k') {
      event.preventDefault();
      applyFormat(textarea, 'link');
    } else if (key === 'e') {
      event.preventDefault();
      applyFormat(textarea, 'code');
    } else if (event.shiftKey && key === 'x') {
      event.preventDefault();
      applyFormat(textarea, 'strike');
    }
  };

  root.querySelectorAll('[data-lk-format]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (disabled) return;
      if (mode === 'preview') setMode('edit');
      applyFormat(textarea, btn.dataset.lkFormat);
    });
  });

  root.querySelectorAll('[data-lk-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.lkMode));
  });

  textarea.addEventListener('input', handleInput);
  textarea.addEventListener('keydown', handleKeydown);

  updateCount();
  requestAnimationFrame(resize);

  return {
    element: root,
    textarea,
    getValue: () => textarea.value,
    setValue(value, { silent = false } = {}) {
      textarea.value = value;
      updateCount();
      resize();
      if (mode === 'preview') previewEl.innerHTML = renderMarkdown(textarea.value);
      if (!silent) onChange(textarea.value);
    },
    clear() {
      textarea.value = '';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    },
    setMode,
    setDisabled(next) {
      disabled = Boolean(next);
      textarea.disabled = disabled;
      root.querySelectorAll('.md-btn, .md-tab').forEach((btn) => {
        btn.disabled = disabled;
      });
    },
    focus() {
      if (disabled) return;
      textarea.focus({ preventScroll: true });
      try {
        textarea.setSelectionRange(textarea.value.length, textarea.value.length);
      } catch (error) {
        /* 忽略 */
      }
    },
    refresh() {
      resize();
    },
    destroy() {
      textarea.removeEventListener('input', handleInput);
      textarea.removeEventListener('keydown', handleKeydown);
    },
  };
}
