/**
 * 首页留言墙 Markdown 编辑器增强
 * 前端构建产物里的编辑器已带基础工具栏，这里在不改构建产物的前提下，
 * 为它补齐与悄悄话 / 管理台一致的删除线、有序列表、代码块工具与 Ctrl+K / Ctrl+E / Ctrl+Shift+X 快捷键。
 */

import { applyFormat, FORMAT_ICONS } from '/shared/md-editor.js';

const EXTRA_TOOLS = [
  ['strike', 'strike', '删除线（Ctrl+Shift+X）', '删除线'],
  ['olist', 'list', '有序列表', '有序列表'],
  ['codeblock', 'code', '代码块', '代码块'],
];

const enhanced = new WeakSet();

function ensureEditMode(editorEl) {
  const editTab = editorEl.querySelector('[data-mode-btn="edit"]');
  if (editTab && editTab.getAttribute('aria-pressed') !== 'true') {
    editTab.click();
  }
}

function enhanceEditor(editorEl) {
  if (enhanced.has(editorEl)) return;
  if (!(editorEl instanceof HTMLElement)) return;
  if (editorEl.closest('.adm-reply-form') || editorEl.querySelector('[data-lk-edit]')) return;
  const textarea = editorEl.querySelector('textarea.md-input');
  const group = editorEl.querySelector('.md-toolbar__group');
  if (!textarea || !group) return;
  enhanced.add(editorEl);

  const addTool = ([format, anchorFormat, title, label]) => {
    if (group.querySelector(`[data-enhance-format="${format}"]`)) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'md-btn';
    button.dataset.enhanceFormat = format;
    button.title = title;
    button.setAttribute('aria-label', label);
    button.innerHTML = FORMAT_ICONS[format] || '';
    button.addEventListener('click', () => {
      if (textarea.disabled) return;
      ensureEditMode(editorEl);
      applyFormat(textarea, format);
    });
    const anchor = group.querySelector(`[data-format="${anchorFormat}"]`);
    if (anchor && anchor.parentElement === group) {
      anchor.insertAdjacentElement('afterend', button);
    } else {
      group.appendChild(button);
    }
  };

  EXTRA_TOOLS.forEach(addTool);

  textarea.addEventListener('keydown', (event) => {
    if (!(event.ctrlKey || event.metaKey)) return;
    const key = event.key.toLowerCase();
    if (key === 'k') {
      event.preventDefault();
      ensureEditMode(editorEl);
      applyFormat(textarea, 'link');
    } else if (key === 'e') {
      event.preventDefault();
      ensureEditMode(editorEl);
      applyFormat(textarea, 'code');
    } else if (event.shiftKey && key === 'x') {
      event.preventDefault();
      ensureEditMode(editorEl);
      applyFormat(textarea, 'strike');
    }
  });
}

function scan() {
  document.querySelectorAll('.md-editor').forEach(enhanceEditor);
}

const observer = new MutationObserver(() => scan());
observer.observe(document.body, { childList: true, subtree: true });

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', scan);
} else {
  scan();
}
