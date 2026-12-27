import { createMessage } from './api.js';
import { createFireworks } from './fireworks.js';
import { countChars, createNameField, MESSAGE_MAX, NAME_MAX, setFieldError } from './forms.js';
import { icon } from './icons.js';
import { closeSheet, getSheetBody, isSheetOpen, openSheet } from './sheet.js';
import { createMarkdownEditor, formatDateTime, ROLE_META, ROLE_ORDER, roleChip } from './ui.js';

const STEPS = ['选择身份', '填写留言', '大功告成'];
const BLESSING_LINES = [
  '愿新的一年，所求皆如愿，所行化坦途；岁岁常欢愉，年年皆胜意。',
  '愿日子清透，世事温柔；心里有光，脚下有路，新岁步步生花。',
  '愿你在新的一年里，眼里有星辰，心中有山海，所遇皆美好。',
];

let flow = null;

function stepIndicator(current) {
  return `
    <ol class="flow-steps" aria-label="提交步骤">
      ${STEPS.map((label, index) => {
        const number = index + 1;
        const status = number < current ? 'done' : number === current ? 'current' : 'upcoming';
        return `
          <li class="flow-step is-${status}" ${number === current ? 'aria-current="step"' : ''}>
            <span class="flow-step__index">${number < current ? icon('checkmark') : number}</span>
            <span class="flow-step__label">${label}</span>
          </li>`;
      }).join('')}
    </ol>`;
}

function cleanupStep(ctx) {
  const callbacks = ctx.cleanups.splice(0);
  for (const callback of callbacks) {
    try {
      callback();
    } catch {
      // A failed cleanup must not block the flow.
    }
  }
}

function setBody(html) {
  const body = getSheetBody();
  if (!body) return null;
  body.innerHTML = html;
  body.scrollTop = 0;
  return body;
}

function openSubmitFlow() {
  if (isSheetOpen()) return;
  const ctx = {
    alive: true,
    role: null,
    draft: { name: '', content: '' },
    submitting: false,
    cleanups: [],
    abort: null,
  };
  flow = ctx;
  openSheet({
    label: '提交新年留言',
    onClose: () => {
      ctx.alive = false;
      if (ctx.abort) ctx.abort.abort();
      ctx.abort = null;
      cleanupStep(ctx);
      if (flow === ctx) flow = null;
    },
  });
  renderStep1(ctx);
}

function selectRole(ctx, grid, role, { focus = false } = {}) {
  ctx.role = role;
  const buttons = Array.from(grid.querySelectorAll('.role-card'));
  const selectedIndex = Math.max(0, ROLE_ORDER.indexOf(role));
  buttons.forEach((button) => {
    const selected = button.dataset.role === role;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-checked', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  const next = document.querySelector('[data-flow-next]');
  if (next) next.disabled = false;
  if (focus) buttons[selectedIndex]?.focus({ preventScroll: true });
}

function renderStep1(ctx, { focus = false } = {}) {
  cleanupStep(ctx);
  const body = setBody(`
    ${stepIndicator(1)}
    <section class="flow-panel" aria-labelledby="flowTitle">
      <div class="flow-heading">
        <p class="panel-eyebrow">第 1 步 / 共 3 步</p>
        <h2 class="panel-title" id="flowTitle" tabindex="-1">选择身份</h2>
        <p class="panel-subtitle">你想以什么身份，在留言墙上留下这句祝福？</p>
      </div>
      <div class="role-grid" role="radiogroup" aria-label="选择留言身份">
        ${ROLE_ORDER.map((role, index) => {
          const meta = ROLE_META[role];
          const selected = ctx.role === role;
          return `
            <button type="button" class="role-card role-card--${role}${selected ? ' is-selected' : ''}" data-role="${role}" role="radio" aria-checked="${selected}" tabindex="${selected || (!ctx.role && index === 0) ? '0' : '-1'}">
              <span class="role-card__icon" aria-hidden="true">${icon(meta.icon)}</span>
              <span class="role-card__body">
                <span class="role-card__title">${meta.label}</span>
                <span class="role-card__hint">${meta.hint}</span>
              </span>
              <span class="role-card__check" aria-hidden="true">${icon('checkmark')}</span>
            </button>`;
        }).join('')}
      </div>
      <div class="flow-actions flow-actions--single">
        <button type="button" class="btn btn--primary btn--wide" data-flow-next ${ctx.role ? '' : 'disabled'}>
          <span>下一步</span>${icon('arrowRight')}
        </button>
      </div>
    </section>
  `);
  if (!body) return;
  const grid = body.querySelector('.role-grid');
  grid.addEventListener('click', (event) => {
    const button = event.target.closest('.role-card');
    if (button) selectRole(ctx, grid, button.dataset.role);
  });
  grid.addEventListener('keydown', (event) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const current = ctx.role || 'student';
    let index = ROLE_ORDER.indexOf(current);
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') index = (index + 1) % ROLE_ORDER.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') index = (index - 1 + ROLE_ORDER.length) % ROLE_ORDER.length;
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = ROLE_ORDER.length - 1;
    selectRole(ctx, grid, ROLE_ORDER[index], { focus: true });
  });
  body.querySelector('[data-flow-next]').addEventListener('click', () => {
    if (!ctx.role) return;
    ctx.draft.name = ctx.draft.name || '';
    renderStep2(ctx);
  });
  if (focus) {
    requestAnimationFrame(() => {
      const target = grid.querySelector('.role-card.is-selected') || grid.querySelector('.role-card');
      target?.focus({ preventScroll: true });
    });
  }
}

function renderStep2(ctx) {
  cleanupStep(ctx);
  const body = setBody(`
    ${stepIndicator(2)}
    <section class="flow-panel" aria-labelledby="flowTitle">
      <div class="flow-heading">
        <div class="flow-heading__row">
          <p class="panel-eyebrow">第 2 步 / 共 3 步</p>
          <span class="flow-role" data-flow-role></span>
        </div>
        <h2 class="panel-title" id="flowTitle" tabindex="-1">填写留言</h2>
        <p class="panel-subtitle">名字和内容都需要填写；留言内容支持 Markdown 语法。</p>
      </div>
      <div class="flow-fields">
        <div data-name-mount></div>
        <div class="field field--content" data-field="content">
          <div class="field__top">
            <label class="field__label" for="messageContent">留言内容<span class="required" aria-hidden="true">*</span><span class="sr-only">（必填）</span></label>
          </div>
          <div data-editor-mount></div>
          <p class="field__error" id="messageContentError" role="alert" hidden></p>
        </div>
      </div>
      <p class="flow-error" id="flowError" role="alert" hidden></p>
      <div class="flow-actions">
        <button type="button" class="btn btn--secondary" data-flow-back>${icon('arrowLeft')}<span>上一步</span></button>
        <button type="button" class="btn btn--primary" data-flow-submit><span>下一步</span>${icon('arrowRight')}</button>
      </div>
    </section>
  `);
  if (!body) return;
  body.querySelector('[data-flow-role]').appendChild(roleChip(ctx.role));

  const errorEl = body.querySelector('#flowError');
  const contentField = body.querySelector('[data-field="content"]');
  const contentError = body.querySelector('#messageContentError');
  const nextButton = body.querySelector('[data-flow-submit]');
  const backButton = body.querySelector('[data-flow-back]');

  const nameField = createNameField({
    id: 'messageName',
    initialValue: ctx.draft.name,
    onChange(value) {
      ctx.draft.name = value;
      if (!errorEl.hidden) errorEl.hidden = true;
    },
  });
  body.querySelector('[data-name-mount]').appendChild(nameField.element);

  const editor = createMarkdownEditor({
    id: 'messageContent',
    placeholder: '写点新年祝福、愿望，或想对大家说的话…',
    maxLength: MESSAGE_MAX,
    ariaDescribedBy: 'messageContentError',
    initialValue: ctx.draft.content,
    onChange(value) {
      ctx.draft.content = value;
      if (!errorEl.hidden) errorEl.hidden = true;
      if (contentError.textContent && value.trim() && countChars(value.trim()) <= MESSAGE_MAX) {
        setFieldError(contentField, contentError, editor.textarea, '');
      }
    },
  });
  body.querySelector('[data-editor-mount]').appendChild(editor.element);
  ctx.cleanups.push(() => editor.destroy());

  backButton.addEventListener('click', () => {
    if (ctx.submitting) return;
    ctx.draft.name = nameField.getValue();
    ctx.draft.content = editor.getValue();
    renderStep1(ctx, { focus: true });
  });
  nextButton.addEventListener('click', () => {
    if (ctx.submitting) return;
    errorEl.hidden = true;
    const rawName = nameField.getValue();
    const rawContent = editor.getValue();
    const name = rawName.trim();
    const content = rawContent.trim();
    let firstInvalid = null;
    if (!name) {
      nameField.setError('请填写留言者名称。');
      firstInvalid = firstInvalid || nameField;
    } else if (countChars(name) > NAME_MAX) {
      nameField.setError(`留言者名称最多 ${NAME_MAX} 个字。`);
      firstInvalid = firstInvalid || nameField;
    } else {
      nameField.clearError();
    }
    if (!content) {
      setFieldError(contentField, contentError, editor.textarea, '请填写留言内容。');
      firstInvalid = firstInvalid || editor;
    } else if (countChars(content) > MESSAGE_MAX) {
      setFieldError(
        contentField,
        contentError,
        editor.textarea,
        `留言内容最多 ${MESSAGE_MAX} 字，当前 ${countChars(content)} 字。`,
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
    submitMessage(ctx, {
      name,
      content,
      nameField,
      editor,
      nextButton,
      backButton,
      errorEl,
    });
  });

  requestAnimationFrame(() => {
    nameField.focus();
  });
}

async function submitMessage(ctx, { name, content, nameField, editor, nextButton, backButton, errorEl }) {
  ctx.submitting = true;
  const controller = new AbortController();
  ctx.abort = controller;
  nextButton.disabled = true;
  backButton.disabled = true;
  nextButton.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>正在送出…</span>';
  errorEl.hidden = true;
  nameField.setDisabled(true);
  editor.setDisabled(true);
  try {
    const data = await createMessage({
      role: ctx.role,
      name,
      content,
      signal: controller.signal,
    });
    if (!ctx.alive) return;
    ctx.submitting = false;
    ctx.abort = null;
    const created = data.message || { name, createdAt: new Date().toISOString() };
    window.dispatchEvent(
      new CustomEvent('nz:messages-changed', {
        detail: { reason: 'create', messageId: created.id || '' },
      }),
    );
    renderStep3(ctx, created);
  } catch (error) {
    if (error?.name === 'AbortError') return;
    if (!ctx.alive) return;
    ctx.submitting = false;
    ctx.abort = null;
    nameField.setDisabled(false);
    editor.setDisabled(false);
    nextButton.disabled = false;
    backButton.disabled = false;
    nextButton.innerHTML = `<span>下一步</span>${icon('arrowRight')}`;
    errorEl.textContent = error?.message || '留言发送失败，请稍后再试。';
    errorEl.hidden = false;
    errorEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

function renderStep3(ctx, created) {
  cleanupStep(ctx);
  const body = setBody(`
    ${stepIndicator(3)}
    <section class="success-panel" aria-labelledby="successTitle">
      <canvas class="success-fireworks" aria-hidden="true"></canvas>
      <div class="success-content">
        <p class="panel-eyebrow success-eyebrow">第 3 步 / 共 3 步</p>
        <div class="success-emblem" aria-hidden="true">${icon('sparkleFilled')}</div>
        <h2 class="panel-title success-title" id="successTitle" tabindex="-1">大功告成</h2>
        <p class="success-lead">你的留言已经贴上墙啦，新年快乐！</p>
        <blockquote class="blessing-card">
          <span class="blessing-card__label">新年祝福</span>
          <p class="blessing-card__text"></p>
        </blockquote>
        <p class="success-meta"></p>
        <button type="button" class="btn btn--primary btn--wide success-close" data-success-close>
          <span>回到留言墙</span>${icon('arrowRight')}
        </button>
      </div>
    </section>
  `);
  if (!body) return;

  const dayIndex = Math.floor(Date.now() / 86400000) % BLESSING_LINES.length;
  body.querySelector('.blessing-card__text').textContent = BLESSING_LINES[dayIndex];
  const submittedAt = created.createdAt ? formatDateTime(created.createdAt, { full: true }) : '刚刚';
  body.querySelector('.success-meta').textContent = `留言者：${created.name || ctx.draft.name} · 提交时间：${submittedAt}`;

  const canvas = body.querySelector('.success-fireworks');
  const fireworks = createFireworks(canvas);
  fireworks.resize();
  fireworks.start();
  ctx.cleanups.push(() => fireworks.stop());

  body.querySelector('[data-success-close]').addEventListener('click', () => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    closeSheet();
    window.setTimeout(() => {
      const wall = document.getElementById('wall');
      if (wall) wall.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    }, 360);
  });

  requestAnimationFrame(() => {
    const title = body.querySelector('#successTitle');
    if (title) {
      title.focus({ preventScroll: true });
    }
    canvas.scrollIntoView({ block: 'nearest' });
  });
}

export function initSubmit() {
  const button = document.getElementById('openSubmitBtn');
  if (!button) return;
  button.addEventListener('click', openSubmitFlow);
}
