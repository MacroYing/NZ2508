import { createReply } from './api.js';
import { decorateEmoji } from './emoji.js';
import { countChars, createNameField, REPLY_MAX, setFieldError } from './forms.js';
import { icon } from './icons.js';
import { renderMarkdown } from './markdown.js';
import { closeSheet, getSheetBody, isSheetOpen, openSheet } from './sheet.js';
import { createMarkdownEditor, formatDateTime, ROLE_META, ROLE_ORDER, roleChip, showToast } from './ui.js';

let current = null;

function cleanupStep(ctx) {
  for (const callback of ctx.cleanups.splice(0)) {
    try {
      callback();
    } catch {
      // Ignore cleanup errors.
    }
  }
}

export function openReplySheet(message) {
  if (isSheetOpen() || !message) return;
  const ctx = {
    alive: true,
    message,
    role: 'student',
    submitting: false,
    cleanups: [],
    abort: null,
  };
  current = ctx;
  openSheet({
    label: '回复留言',
    onClose: () => {
      ctx.alive = false;
      if (ctx.abort) ctx.abort.abort();
      ctx.abort = null;
      cleanupStep(ctx);
      if (current === ctx) current = null;
    },
  });
  renderReply(ctx);
}

function renderReply(ctx) {
  cleanupStep(ctx);
  const body = getSheetBody();
  if (!body) return;
  body.innerHTML = `
    <section class="reply-panel" aria-labelledby="replyTitle">
      <div class="flow-heading">
        <p class="panel-eyebrow">回复留言</p>
        <h2 class="panel-title" id="replyTitle" tabindex="-1">写下回复</h2>
        <p class="panel-subtitle">回应这份新年祝福，回复会显示在原留言下方。</p>
      </div>
      <article class="reply-parent" aria-label="被回复的留言">
        <div class="reply-parent__head">
          <div class="reply-parent__who"></div>
          <time class="reply-parent__time"></time>
        </div>
        <div class="reply-parent__content markdown-body"></div>
      </article>
      <div class="reply-form">
        <div class="field">
          <div class="field__top">
            <span class="field__label" id="replyRoleLabel">选择身份</span>
          </div>
          <div class="role-pills" role="radiogroup" aria-labelledby="replyRoleLabel">
            ${ROLE_ORDER.map((role) => {
              const meta = ROLE_META[role];
              const selected = ctx.role === role;
              return `
                <button type="button" class="role-pill role-pill--${role}${selected ? ' is-selected' : ''}" data-role="${role}" role="radio" aria-checked="${selected}" tabindex="${selected ? '0' : '-1'}">
                  ${icon(meta.icon)}<span>${meta.label}</span>
                </button>`;
            }).join('')}
          </div>
        </div>
        <div data-reply-name-mount></div>
        <div class="field field--content" data-field="content">
          <div class="field__top">
            <label class="field__label" for="replyContent">留言内容<span class="required" aria-hidden="true">*</span><span class="sr-only">（必填）</span></label>
          </div>
          <div data-reply-editor-mount></div>
          <p class="field__error" id="replyContentError" role="alert" hidden></p>
        </div>
      </div>
      <p class="flow-error" id="replyFlowError" role="alert" hidden></p>
      <div class="flow-actions flow-actions--single">
        <button type="button" class="btn btn--primary btn--wide" data-reply-submit>${icon('send')}<span>发布回复</span></button>
      </div>
    </section>
  `;
  body.scrollTop = 0;

  const original = ctx.message;
  const who = body.querySelector('.reply-parent__who');
  const avatar = document.createElement('span');
  avatar.className = 'avatar avatar--sm';
  avatar.setAttribute('aria-hidden', 'true');
  avatar.appendChild(roleChip(original.role));
  const parentName = document.createElement('span');
  parentName.className = 'reply-parent__name';
  parentName.textContent = original.name;
  const parentMeta = document.createElement('span');
  parentMeta.className = 'reply-parent__chip';
  parentMeta.appendChild(roleChip(original.role));
  who.append(parentName, parentMeta);
  const time = body.querySelector('.reply-parent__time');
  time.dateTime = original.createdAt;
  time.textContent = formatDateTime(original.createdAt);
  time.title = formatDateTime(original.createdAt, { full: true });
  const parentContent = body.querySelector('.reply-parent__content');
  parentContent.innerHTML = renderMarkdown(original.content);
  decorateEmoji(parentContent);

  const roleGroup = body.querySelector('.role-pills');
  function selectRole(role, { focus = false } = {}) {
    ctx.role = role;
    roleGroup.querySelectorAll('.role-pill').forEach((button) => {
      const selected = button.dataset.role === role;
      button.classList.toggle('is-selected', selected);
      button.setAttribute('aria-checked', String(selected));
      button.tabIndex = selected ? 0 : -1;
      if (selected && focus) button.focus({ preventScroll: true });
    });
  }
  roleGroup.addEventListener('click', (event) => {
    const button = event.target.closest('.role-pill');
    if (button) selectRole(button.dataset.role);
  });
  roleGroup.addEventListener('keydown', (event) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    let index = ROLE_ORDER.indexOf(ctx.role);
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') index = (index + 1) % ROLE_ORDER.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') index = (index - 1 + ROLE_ORDER.length) % ROLE_ORDER.length;
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = ROLE_ORDER.length - 1;
    selectRole(ROLE_ORDER[index], { focus: true });
  });

  const errorEl = body.querySelector('#replyFlowError');
  const contentField = body.querySelector('[data-field="content"]');
  const contentError = body.querySelector('#replyContentError');
  const submitButton = body.querySelector('[data-reply-submit]');

  const nameField = createNameField({
    id: 'replyName',
    onChange() {
      if (!errorEl.hidden) errorEl.hidden = true;
    },
  });
  body.querySelector('[data-reply-name-mount]').appendChild(nameField.element);

  const editor = createMarkdownEditor({
    id: 'replyContent',
    placeholder: '写下你的回复，支持 Markdown 语法…',
    maxLength: REPLY_MAX,
    compact: true,
    minHeight: 110,
    ariaDescribedBy: 'replyContentError',
    onChange(value) {
      if (!errorEl.hidden) errorEl.hidden = true;
      if (contentError.textContent && value.trim() && countChars(value.trim()) <= REPLY_MAX) {
        setFieldError(contentField, contentError, editor.textarea, '');
      }
    },
  });
  body.querySelector('[data-reply-editor-mount]').appendChild(editor.element);
  ctx.cleanups.push(() => editor.destroy());

  submitButton.addEventListener('click', () => submitReply(ctx, { nameField, editor, errorEl, submitButton, contentField, contentError }));
}

async function submitReply(ctx, { nameField, editor, errorEl, submitButton, contentField, contentError }) {
  if (ctx.submitting) return;
  errorEl.hidden = true;
  const name = nameField.getValue().trim();
  const content = editor.getValue().trim();
  let firstInvalid = null;
  if (!name) {
    nameField.setError('请填写留言者名称。');
    firstInvalid = nameField;
  } else {
    nameField.clearError();
  }
  if (!content) {
    setFieldError(contentField, contentError, editor.textarea, '请填写留言内容。');
    firstInvalid = firstInvalid || editor;
  } else if (countChars(content) > REPLY_MAX) {
    setFieldError(
      contentField,
      contentError,
      editor.textarea,
      `回复内容最多 ${REPLY_MAX} 字，当前 ${countChars(content)} 字。`,
    );
    firstInvalid = firstInvalid || editor;
  } else {
    setFieldError(contentField, contentError, editor.textarea, '');
  }
  if (firstInvalid) {
    if (firstInvalid === editor) {
      editor.textarea.scrollIntoView({ block: 'center', behavior: 'smooth' });
      editor.focus();
    } else {
      firstInvalid.focus();
    }
    return;
  }

  ctx.submitting = true;
  const controller = new AbortController();
  ctx.abort = controller;
  submitButton.disabled = true;
  submitButton.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>正在发布…</span>';
  nameField.setDisabled(true);
  editor.setDisabled(true);
  try {
    await createReply({
      messageId: ctx.message.id,
      role: ctx.role,
      name,
      content,
      signal: controller.signal,
    });
    if (!ctx.alive) return;
    ctx.submitting = false;
    ctx.abort = null;
    window.dispatchEvent(
      new CustomEvent('nz:messages-changed', {
        detail: { reason: 'reply', messageId: ctx.message.id },
      }),
    );
    closeSheet();
    showToast('回复已经发布啦', { tone: 'success' });
  } catch (error) {
    if (error?.name === 'AbortError') return;
    if (!ctx.alive) return;
    ctx.submitting = false;
    ctx.abort = null;
    submitButton.disabled = false;
    submitButton.innerHTML = `${icon('send')}<span>发布回复</span>`;
    nameField.setDisabled(false);
    editor.setDisabled(false);
    errorEl.textContent = error?.message || '回复发布失败，请稍后再试。';
    errorEl.hidden = false;
    errorEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}
