import { icon } from './icons.js';
import {
  bindEmojiInput,
  decorateEmoji,
  emojiCategories,
  emojiHTML,
  emojiItems,
  emojiSpanForItem,
  insertAtCursor,
  isEmojiLoaded,
  loadEmoji,
} from './emoji.js';
import { renderMarkdown } from './markdown.js';

export const ROLE_META = {
  student: { label: '学生', icon: 'graduation', hint: '把新年的愿望写下来' },
  teacher: { label: '老师', icon: 'bookOpen', hint: '把温暖的期许送给大家' },
  guest: { label: '客串', icon: 'guest', hint: '路过，也留一句祝福' },
};

export const ROLE_ORDER = ['student', 'teacher', 'guest'];

export function roleLabel(role) {
  return (ROLE_META[role] || ROLE_META.guest).label;
}

export function roleChip(role) {
  const meta = ROLE_META[role] || ROLE_META.guest;
  const span = document.createElement('span');
  span.className = `role-chip role-chip--${role in ROLE_META ? role : 'guest'}`;
  span.innerHTML = icon(meta.icon);
  span.appendChild(document.createTextNode(meta.label));
  return span;
}

export function formatDateTime(value, { full = false } = {}) {
  const parsed = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(parsed)) return '';
  const date = new Date(parsed + 8 * 60 * 60 * 1000);
  const pad = (number) => String(number).padStart(2, '0');
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  const hour = pad(date.getUTCHours());
  const minute = pad(date.getUTCMinutes());
  const second = pad(date.getUTCSeconds());
  if (full) return `${year}-${pad(month)}-${pad(day)} ${hour}:${minute}:${second}`;
  return `${month}月${day}日 ${hour}:${minute}`;
}

let toastTimer = 0;

export function showToast(message, { tone = 'info', duration = 3400 } = {}) {
  const root = document.getElementById('toastRoot');
  if (!root) return;
  root.innerHTML = '';
  const toast = document.createElement('div');
  toast.className = `toast toast--${tone}`;
  toast.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  toast.innerHTML = `<span class="toast__icon">${icon(tone === 'error' ? 'errorCircle' : 'checkCircle')}</span><span class="toast__text"></span>`;
  const text = toast.querySelector('.toast__text');
  text.textContent = String(message);
  decorateEmoji(text);
  root.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
    window.setTimeout(() => toast.remove(), 260);
  }, duration);
}

const EMOJI_CATEGORY_LABELS = {
  'Smileys & Emotion': '表情',
  'People & Body': '人物',
  'Animals & Nature': '动物自然',
  'Food & Drink': '美食饮品',
  'Travel & Places': '旅行地点',
  Activities: '活动',
  Objects: '物件',
  Symbols: '符号',
  Flags: '旗帜',
  Component: '组件',
};

function emojiDisplayKey(item) {
  const keys = item.keys || [];
  return keys.find((key) => !key.includes('\uFE0F')) || keys[0] || '';
}

function wrapSelection(textarea, before, after, fallback) {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? textarea.value.length;
  const selected = textarea.value.slice(start, end) || fallback;
  textarea.value = textarea.value.slice(0, start) + before + selected + after + textarea.value.slice(end);
  const selectionStart = start + before.length;
  const selectionEnd = selectionStart + selected.length;
  textarea.setSelectionRange(selectionStart, selectionEnd);
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

function prefixLines(textarea, makePrefix) {
  const value = textarea.value;
  const start = textarea.selectionStart ?? value.length;
  const end = textarea.selectionEnd ?? value.length;
  const blockStart = value.lastIndexOf('\n', Math.max(0, start - 1)) + 1;
  let blockEnd = value.indexOf('\n', end);
  if (blockEnd === -1) blockEnd = value.length;
  const before = value.slice(0, blockStart);
  const block = value.slice(blockStart, blockEnd);
  const after = value.slice(blockEnd);
  const next = block
    .split('\n')
    .map((line, index) => makePrefix(line, index))
    .join('\n');
  textarea.value = before + next + after;
  const delta = next.length - block.length;
  textarea.setSelectionRange(Math.max(0, start + delta), Math.max(0, end + delta));
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * A compact Markdown editor with an edit/preview switch and an Apple emoji picker.
 * The native textarea stays transparent over an emoji mirror so typing & paste stay native.
 */
export function createMarkdownEditor({
  id,
  placeholder = '',
  maxLength = 1000,
  ariaLabel = '',
  ariaDescribedBy = '',
  initialValue = '',
  minHeight = 132,
  compact = false,
  onChange = () => {},
}) {
  const wrapper = document.createElement('div');
  wrapper.className = `md-editor${compact ? ' md-editor--compact' : ''}`;
  const tools = [
    ['bold', 'bold', '加粗', '粗体'],
    ['italic', 'italic', '斜体', '斜体文字'],
    ['heading', 'heading', '标题', '小标题'],
    ['list', 'list', '列表', '列表项'],
    ['quote', 'quote', '引用', '引用文字'],
    ['link', 'link', '链接', '链接文字'],
    ['code', 'code', '行内代码', '代码'],
  ];
  wrapper.innerHTML = `
    <div class="md-toolbar" role="toolbar" aria-label="Markdown 编辑器工具栏">
      <div class="md-toolbar__group">
        ${tools
          .map(
            ([key, iconName, label]) =>
              `<button type="button" class="md-btn" data-format="${key}" title="${label}" aria-label="${label}">${icon(iconName)}</button>`,
          )
          .join('')}
      </div>
      <div class="md-toolbar__spacer"></div>
      <button type="button" class="md-btn md-btn--emoji" data-emoji-toggle aria-label="插入表情" title="插入表情" aria-expanded="false">${icon('emoji')}</button>
      <div class="md-tabs" role="group" aria-label="编辑与预览">
        <button type="button" class="md-tab" data-mode-btn="edit" aria-pressed="true">编辑</button>
        <button type="button" class="md-tab" data-mode-btn="preview" aria-pressed="false">预览</button>
      </div>
    </div>
    <div class="md-editor__surface">
      <div class="md-editor__edit">
        <div class="emoji-mirror md-mirror" aria-hidden="true"><span class="emoji-mirror__inner"></span></div>
        <textarea class="md-input emoji-native" spellcheck="false" autocapitalize="sentences" autocomplete="off"></textarea>
      </div>
      <div class="md-editor__preview markdown-body" hidden></div>
    </div>
    <div class="md-editor__foot">
      <span class="md-editor__hint">支持 Markdown</span>
      <span class="md-editor__count"><span data-count>0</span> / ${maxLength}</span>
    </div>
    <div class="emoji-popover" hidden role="group" aria-label="Apple 风格表情选择器">
      <div class="emoji-popover__head">
        <span class="emoji-popover__title">表情</span>
        <button type="button" class="md-btn md-btn--tiny" data-emoji-close aria-label="关闭表情面板">${icon('close')}</button>
      </div>
      <div class="emoji-popover__tabs" role="tablist" aria-label="表情分类"></div>
      <div class="emoji-popover__grid" role="list"></div>
    </div>
  `;

  const textarea = wrapper.querySelector('textarea');
  textarea.id = id;
  textarea.placeholder = placeholder;
  if (ariaLabel) textarea.setAttribute('aria-label', ariaLabel);
  if (ariaDescribedBy) textarea.setAttribute('aria-describedby', ariaDescribedBy);
  textarea.rows = compact ? 4 : 6;
  textarea.style.minHeight = `${minHeight}px`;

  const editPane = wrapper.querySelector('.md-editor__edit');
  const preview = wrapper.querySelector('.md-editor__preview');
  const mirror = wrapper.querySelector('.md-mirror');
  const countEl = wrapper.querySelector('[data-count]');
  const emojiToggle = wrapper.querySelector('[data-emoji-toggle]');
  const popover = wrapper.querySelector('.emoji-popover');
  const pickerTabs = wrapper.querySelector('.emoji-popover__tabs');
  const pickerGrid = wrapper.querySelector('.emoji-popover__grid');
  const modeButtons = Array.from(wrapper.querySelectorAll('[data-mode-btn]'));
  let mode = 'edit';
  let pickerBuilt = false;
  let activeCategory = '';
  let disabled = false;

  const mirrorController = bindEmojiInput(textarea, mirror, { multiline: true });

  function autoGrow() {
    if (mode !== 'edit' || !textarea.isConnected) return;
    const maxHeight = Math.min(380, Math.round(window.innerHeight * 0.42));
    textarea.style.height = 'auto';
    const next = Math.min(Math.max(textarea.scrollHeight, minHeight), maxHeight);
    textarea.style.height = `${next}px`;
    mirrorController.update();
  }

  function updateMeta() {
    const length = Array.from(textarea.value).length;
    countEl.textContent = String(length);
    countEl.parentElement?.classList.toggle('is-over', length > maxLength);
  }

  function setMode(nextMode) {
    mode = nextMode;
    modeButtons.forEach((button) => {
      const active = button.dataset.modeBtn === mode;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    });
    if (mode === 'preview') {
      preview.innerHTML = renderMarkdown(textarea.value);
      decorateEmoji(preview);
      editPane.hidden = true;
      preview.hidden = false;
    } else {
      editPane.hidden = false;
      preview.hidden = true;
      requestAnimationFrame(() => {
        autoGrow();
        textarea.focus({ preventScroll: true });
      });
    }
  }

  function ensurePicker() {
    if (pickerBuilt) return;
    const categories = emojiCategories();
    if (!categories.length && !isEmojiLoaded()) {
      pickerBuilt = true;
      pickerGrid.innerHTML = '<p class="emoji-popover__empty">表情正在加载…</p>';
      loadEmoji().then(() => {
        if (!wrapper.isConnected) return;
        if (emojiCategories().length) {
          pickerBuilt = false;
          ensurePicker();
        } else {
          pickerGrid.innerHTML = '<p class="emoji-popover__empty">表情资源加载失败，仍可使用系统表情。</p>';
        }
      });
      return;
    }
    pickerBuilt = true;
    activeCategory = categories.includes('Smileys & Emotion') ? 'Smileys & Emotion' : categories[0] || '';
    if (!categories.length) {
      pickerGrid.innerHTML = '<p class="emoji-popover__empty">表情资源加载失败，仍可使用系统表情。</p>';
      return;
    }
    pickerTabs.innerHTML = '';
    for (const category of categories) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'emoji-tab';
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(category === activeCategory));
      button.textContent = EMOJI_CATEGORY_LABELS[category] || category;
      button.addEventListener('click', () => {
        activeCategory = category;
        pickerTabs.querySelectorAll('.emoji-tab').forEach((tab) => tab.setAttribute('aria-selected', String(tab === button)));
        renderPickerGrid();
      });
      pickerTabs.appendChild(button);
    }
    renderPickerGrid();
  }

  function renderPickerGrid() {
    pickerGrid.innerHTML = '';
    for (const item of emojiItems(activeCategory)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'emoji-pick';
      button.setAttribute('role', 'listitem');
      button.setAttribute('aria-label', `插入表情 ${item.name}`);
      button.title = item.name;
      button.appendChild(emojiSpanForItem(item));
      button.addEventListener('click', (event) => {
        event.preventDefault();
        insertAtCursor(textarea, emojiDisplayKey(item));
        if (mode === 'preview') setMode('edit');
      });
      pickerGrid.appendChild(button);
    }
  }

  function setEmojiOpen(open) {
    if (open) {
      ensurePicker();
      popover.hidden = false;
      requestAnimationFrame(() => popover.classList.add('is-open'));
    } else {
      popover.classList.remove('is-open');
      window.setTimeout(() => {
        if (!popover.classList.contains('is-open')) popover.hidden = true;
      }, 160);
    }
    emojiToggle.setAttribute('aria-expanded', String(open));
    emojiToggle.classList.toggle('is-active', open);
  }

  textarea.addEventListener('input', () => {
    updateMeta();
    autoGrow();
    onChange(textarea.value);
  });
  textarea.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
      event.preventDefault();
      wrapSelection(textarea, '**', '**', '加粗文字');
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'i') {
      event.preventDefault();
      wrapSelection(textarea, '*', '*', '斜体文字');
    }
  });

  wrapper.querySelectorAll('[data-format]').forEach((button) => {
    button.addEventListener('click', () => {
      if (disabled) return;
      if (mode === 'preview') setMode('edit');
      textarea.focus({ preventScroll: true });
      switch (button.dataset.format) {
        case 'bold':
          wrapSelection(textarea, '**', '**', '加粗文字');
          break;
        case 'italic':
          wrapSelection(textarea, '*', '*', '斜体文字');
          break;
        case 'heading':
          prefixLines(textarea, (line) => (line.trim() ? `## ${line.replace(/^#{1,6}\s+/, '')}` : '## '));
          break;
        case 'list':
          prefixLines(textarea, (line) => (line.trim() ? `- ${line.replace(/^[-*]\s+/, '')}` : '- '));
          break;
        case 'quote':
          prefixLines(textarea, (line) => (line.trim() ? `> ${line.replace(/^>\s?/, '')}` : '> '));
          break;
        case 'link':
          wrapSelection(textarea, '[', '](https://)', '链接文字');
          break;
        case 'code':
          wrapSelection(textarea, '`', '`', '代码');
          break;
        default:
          break;
      }
      autoGrow();
    });
  });

  modeButtons.forEach((button) => {
    button.addEventListener('click', () => setMode(button.dataset.modeBtn));
  });
  emojiToggle.addEventListener('click', () => {
    const willOpen = !popover.classList.contains('is-open');
    if (willOpen && mode === 'preview') setMode('edit');
    setEmojiOpen(willOpen);
  });
  wrapper.querySelector('[data-emoji-close]').addEventListener('click', () => {
    setEmojiOpen(false);
    textarea.focus({ preventScroll: true });
  });

  function onDocumentPointerDown(event) {
    if (popover.hidden) return;
    if (!wrapper.contains(event.target)) setEmojiOpen(false);
  }
  function onDocumentKeyDown(event) {
    if (event.key === 'Escape' && !popover.hidden) {
      setEmojiOpen(false);
      event.preventDefault();
      event.stopImmediatePropagation();
      textarea.focus({ preventScroll: true });
    }
  }
  document.addEventListener('pointerdown', onDocumentPointerDown, true);
  document.addEventListener('keydown', onDocumentKeyDown, true);

  if (initialValue) textarea.value = initialValue;
  updateMeta();
  requestAnimationFrame(autoGrow);

  return {
    element: wrapper,
    textarea,
    getValue: () => textarea.value,
    setValue(value, { silent = false } = {}) {
      textarea.value = value;
      updateMeta();
      autoGrow();
      if (mode === 'preview') {
        preview.innerHTML = renderMarkdown(textarea.value);
        decorateEmoji(preview);
      }
      if (!silent) onChange(textarea.value);
    },
    clear() {
      textarea.value = '';
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    },
    setMode,
    setDisabled(value) {
      disabled = value;
      textarea.disabled = value;
      wrapper.querySelectorAll('.md-btn, .md-tab').forEach((button) => {
        button.disabled = value;
      });
    },
    focus() {
      textarea.focus({ preventScroll: false });
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);
    },
    refresh: () => {
      mirrorController.update();
      autoGrow();
    },
    destroy() {
      document.removeEventListener('pointerdown', onDocumentPointerDown, true);
      document.removeEventListener('keydown', onDocumentKeyDown, true);
    },
  };
}

/** Wraps a small static input with a live Apple-emoji mirror. */
export function bindFieldMirror(input, mirror, { multiline = false } = {}) {
  return bindEmojiInput(input, mirror, { multiline });
}

export { emojiHTML };
