/**
 * NZ2508 · 悄悄话
 * 写信、生成专属链接、接收者查看与发送者管理，统一调用 /api/private.php
 * Markdown 编辑器与渲染复用 /shared/md-editor.js 与 /shared/markdown.js
 */

import { renderMarkdown } from '/shared/markdown.js';
import { createMarkdownEditor } from '/shared/md-editor.js';
import { createNoteShareBlob } from '/private/share-image.js';

const API_URL = '/api/private.php';
const THEME_KEY = 'nz2508-theme';

const ROLES = {
  student: { label: '学生', icon: 'graduation' },
  teacher: { label: '老师', icon: 'bookOpen' },
  guest: { label: '客串', icon: 'user' },
};

const ICONS = {
  sun: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
  moon: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.5A8.5 8.5 0 1 1 8.5 3.5a7 7 0 0 0 12 12z"/></svg>',
  lock: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
  edit: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L18.6 9.4a2.1 2.1 0 0 0 0-3l-1-1a2.1 2.1 0 0 0-3 0L4 16z"/><path d="m13.2 6.8 4 4"/></svg>',
  arrowRight: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>',
  check: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.2 12.4 2.6 2.6 5-5.6"/></svg>',
  alert: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.2M12 16.3h.01"/></svg>',
  send: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3 10.5 13.5M21 3l-6.8 18-3.7-7.5L3 9.8z"/></svg>',
  bookmark: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10a1 1 0 0 1 1 1v15l-6-3.6L6 20V5a1 1 0 0 1 1-1z"/></svg>',
  copy: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15.5V6a2 2 0 0 1 2-2h9.5"/></svg>',
  image: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="3"/><circle cx="9" cy="10.5" r="1.6"/><path d="m4.5 17.5 4.6-4.2 3.4 3 2.6-2.4 4.4 4"/></svg>',
  download: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 11.2 12 15.7l4.5-4.5M5 19.5h14"/></svg>',
  clock: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.4 2"/></svg>',
  refresh: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a8 8 0 1 0-2.4 5.9M20 5.5v6h-6"/></svg>',
  trash: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M6.5 7l1 11.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5L18 7M10 11v6M14 11v6"/></svg>',
  eye: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  graduation: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.2 12 5l9 4.2-9 4.2z"/><path d="M7 11.3v4.2c0 1.6 2.2 2.8 5 2.8s5-1.2 5-2.8v-4.2"/></svg>',
  bookOpen: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5c3-1 6-.5 9 1.5 3-2 6-2.5 9-1.5v13c-3-1-6-.5-9 1.5-3-2-6-2.5-9-1.5z"/><path d="M12 7v13"/></svg>',
  user: '<svg class="pvt-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c0-3.4 3.4-6 7.5-6s7.5 2.6 7.5 6"/></svg>',
};

const svgIcon = (name) => ICONS[name] || '';

/* ---------- 基础工具 ---------- */

const $ = (id) => document.getElementById(id);

const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const pad2 = (value) => String(value).padStart(2, '0');

function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    const svg = ICONS[el.dataset.icon];
    if (svg) el.innerHTML = svg;
  });
}

function formatMonthDay(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const date = new Date(ms + 8 * 60 * 60 * 1000);
  return `${date.getUTCMonth() + 1} 月 ${date.getUTCDate()} 日 ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

function formatFull(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const date = new Date(ms + 8 * 60 * 60 * 1000);
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())} ${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
}

function formatTtl(expiresAt) {
  if (expiresAt === null || expiresAt === undefined || expiresAt === '') return '长期有效';
  const ms = Number(expiresAt);
  if (!Number.isFinite(ms) || ms <= 0) return '长期有效';
  return `有效期至 ${formatFull(ms)}`;
}

function normalizeRole(role) {
  return ROLES[role] ? role : 'guest';
}

function roleChipHtml(role) {
  const meta = ROLES[role];
  return `<span class="role-chip role-chip--${role}">${svgIcon(meta.icon)}${meta.label}</span>`;
}

hydrateIcons();

/* ---------- 主题 ---------- */

const themeRoot = document.documentElement;
const themeToggle = $('themeToggle');

function applyThemeLabel() {
  const isDark = themeRoot.dataset.theme === 'dark';
  themeToggle.setAttribute('aria-label', isDark ? '切换到亮色模式' : '切换到暗色模式');
}

themeToggle.addEventListener('click', () => {
  const next = themeRoot.dataset.theme === 'dark' ? 'light' : 'dark';
  themeRoot.dataset.theme = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch (error) {
    /* 忽略 */
  }
  applyThemeLabel();
});

applyThemeLabel();

/* ---------- 接口 ---------- */

async function requestJson(response) {
  let json = null;
  try {
    json = await response.json();
  } catch (error) {
    json = null;
  }
  if (!response.ok || !json || json.ok !== true) {
    const info = (json && json.error) || {};
    const error = new Error(info.message || '操作没有成功，请稍后再试。');
    error.code = info.code || '';
    error.status = response.status;
    throw error;
  }
  return json.data && typeof json.data === 'object' ? json.data : {};
}

async function apiPost(payload) {
  let response;
  try {
    response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (error) {
    const networkError = new Error('网络好像开小差了，请检查网络后再试。');
    networkError.status = 0;
    throw networkError;
  }
  return requestJson(response);
}

/* ---------- 轻提示与确认弹窗 ---------- */

const toastRoot = $('toastRoot');

function toast(message, tone = 'ok') {
  const item = document.createElement('div');
  item.className = `pvt-toast pvt-toast--${tone === 'error' ? 'error' : 'ok'}`;
  item.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  item.innerHTML = `<span class="pvt-toast__icon" data-icon="${tone === 'error' ? 'alert' : 'check'}" aria-hidden="true"></span><span class="pvt-toast__text">${esc(message)}</span>`;
  hydrateIcons(item);
  toastRoot.appendChild(item);
  requestAnimationFrame(() => item.classList.add('is-visible'));
  window.setTimeout(() => {
    item.classList.remove('is-visible');
    window.setTimeout(() => item.remove(), 260);
  }, 3200);
}

const confirmLayer = $('confirmLayer');
const confirmIcon = $('confirmIcon');
const confirmTitle = $('confirmTitle');
const confirmText = $('confirmText');
const confirmOk = $('confirmOk');
const confirmCancel = $('confirmCancel');
let confirmResolver = null;
let confirmReturnFocus = null;

function openConfirm({ title, text, confirmLabel = '确认', icon = 'alert' }) {
  confirmIcon.innerHTML = svgIcon(icon) || svgIcon('alert');
  confirmTitle.textContent = title;
  confirmText.textContent = text;
  confirmOk.textContent = confirmLabel;
  confirmReturnFocus = document.activeElement;
  confirmLayer.hidden = false;
  document.body.classList.add('pvt-modal-open');
  confirmCancel.focus({ preventScroll: true });
  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

function closeConfirm(result) {
  if (confirmLayer.hidden) return;
  confirmLayer.hidden = true;
  document.body.classList.remove('pvt-modal-open');
  const resolver = confirmResolver;
  confirmResolver = null;
  if (resolver) resolver(result);
  if (confirmReturnFocus && typeof confirmReturnFocus.focus === 'function') {
    confirmReturnFocus.focus({ preventScroll: true });
  }
  confirmReturnFocus = null;
}

confirmOk.addEventListener('click', () => closeConfirm(true));
confirmCancel.addEventListener('click', () => closeConfirm(false));
$('confirmScrim').addEventListener('click', () => closeConfirm(false));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeConfirm(false);
});

/* ---------- 视图切换 ---------- */

const sections = {
  compose: $('composeView'),
  success: $('successView'),
  view: $('viewSection'),
  manage: $('manageSection'),
};

function showSection(name) {
  Object.entries(sections).forEach(([key, el]) => {
    el.hidden = key !== name;
  });
  try {
    window.scrollTo({ top: 0, behavior: 'auto' });
  } catch (error) {
    /* 忽略 */
  }
}

/* ---------- 写信视图 ---------- */

const composeForm = $('composeForm');
const senderNameInput = $('senderName');
const recipientNameInput = $('recipientName');
const contentInput = $('content');
const composeError = $('composeError');
const composeSubmit = $('composeSubmit');
const receiverDesc = $('receiverDesc');
const receiverUrlEl = $('receiverUrl');
const manageUrlEl = $('manageUrl');
const successTtl = $('successTtl');
const copyReceiver = $('copyReceiver');
const copyManage = $('copyManage');
const shareReceiver = $('shareReceiver');
const againBtn = $('againBtn');

const MAX_NAME = 24;
const MAX_CONTENT = 500;
const COMPOSE_SUBMIT_HTML = composeSubmit.innerHTML;

const contentEditor = createMarkdownEditor({
  textarea: contentInput,
  maxLength: MAX_CONTENT,
  minHeight: 150,
  hint: '支持 Markdown',
});

let senderRole = 'student';
let senderTtl = 30;
const currentLinks = { receiver: '', manage: '' };
const currentNote = { recipientName: '' };

function setRole(role) {
  if (!ROLES[role]) return;
  senderRole = role;
  document.querySelectorAll('#roleTabs [data-role]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.role === role));
  });
}

function setTtl(ttl) {
  senderTtl = Number(ttl);
  document.querySelectorAll('#ttlTabs [data-ttl]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(Number(btn.dataset.ttl) === senderTtl));
  });
}

document.querySelectorAll('#roleTabs [data-role]').forEach((btn) => {
  btn.addEventListener('click', () => setRole(btn.dataset.role));
});

document.querySelectorAll('#ttlTabs [data-ttl]').forEach((btn) => {
  btn.addEventListener('click', () => setTtl(btn.dataset.ttl));
});

function showComposeError(message) {
  if (!message) {
    composeError.hidden = true;
    composeError.textContent = '';
    return;
  }
  composeError.hidden = false;
  composeError.textContent = message;
}

function setComposeBusy(busy) {
  composeSubmit.disabled = busy;
  composeSubmit.innerHTML = busy
    ? '<span class="spinner" aria-hidden="true"></span><span>正在生成…</span>'
    : COMPOSE_SUBMIT_HTML;
  if (!busy) hydrateIcons(composeSubmit);
}

composeForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const senderName = senderNameInput.value.trim();
  const recipientName = recipientNameInput.value.trim();
  const content = contentInput.value.trim();

  if (!senderName) {
    showComposeError('请填写你的名字。');
    senderNameInput.focus();
    return;
  }
  if (Array.from(senderName).length > MAX_NAME) {
    showComposeError('名字不能超过 24 个字。');
    senderNameInput.focus();
    return;
  }
  if (!recipientName) {
    showComposeError('请填写接收者名字。');
    recipientNameInput.focus();
    return;
  }
  if (Array.from(recipientName).length > MAX_NAME) {
    showComposeError('名字不能超过 24 个字。');
    recipientNameInput.focus();
    return;
  }
  if (!content) {
    showComposeError('请填写悄悄话内容。');
    contentInput.focus();
    return;
  }
  if (Array.from(content).length > MAX_CONTENT) {
    showComposeError('悄悄话内容不能超过 500 个字。');
    contentInput.focus();
    return;
  }

  showComposeError('');
  setComposeBusy(true);
  try {
    const data = await apiPost({
      action: 'send',
      senderName,
      senderRole,
      recipientName,
      content,
      ttlDays: senderTtl,
    });
    showSuccess(data);
  } catch (error) {
    showComposeError(error.message || '发送失败了，请稍后再试。');
  } finally {
    setComposeBusy(false);
  }
});

/* ---------- 成功视图 ---------- */

const copyTimers = new WeakMap();

function flashCopied(button) {
  const label = button.querySelector('[data-copy-label]');
  if (!label) return;
  label.textContent = '已复制';
  window.clearTimeout(copyTimers.get(button));
  copyTimers.set(
    button,
    window.setTimeout(() => {
      label.textContent = '复制';
    }, 1800),
  );
}

function resetCopyLabel(button) {
  const label = button.querySelector('[data-copy-label]');
  if (!label) return;
  window.clearTimeout(copyTimers.get(button));
  label.textContent = '复制';
}

function showSuccess(data) {
  const recipientName = String(data.recipientName || '');
  const receiverUrl = `${window.location.origin}/private/?view=${data.viewToken}`;
  const manageUrl = `${window.location.origin}/private/?manage=${data.manageToken}`;
  currentLinks.receiver = receiverUrl;
  currentLinks.manage = manageUrl;
  currentNote.recipientName = recipientName;
  receiverDesc.textContent = `把这个链接发给「${recipientName}」，对方打开就能看到`;
  receiverUrlEl.textContent = receiverUrl;
  manageUrlEl.textContent = manageUrl;
  successTtl.textContent = formatTtl(data.expiresAt);
  resetCopyLabel(copyReceiver);
  resetCopyLabel(copyManage);
  showSection('success');
}

async function writeClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch (error) {
      /* 继续尝试回退方案 */
    }
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '-1000px';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  try {
    area.setSelectionRange(0, text.length);
  } catch (error) {
    /* 忽略 */
  }
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch (error) {
    ok = false;
  }
  area.remove();
  if (!ok) throw new Error('copy failed');
}

function selectElementText(el) {
  if (!el) return;
  try {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  } catch (error) {
    /* 忽略 */
  }
}

async function copyLink(text, button, urlEl) {
  if (!text) return;
  try {
    await writeClipboard(text);
    toast('已复制');
    flashCopied(button);
  } catch (error) {
    selectElementText(urlEl);
    toast('复制失败，请手动选中链接复制', 'error');
  }
}

copyReceiver.addEventListener('click', () => copyLink(currentLinks.receiver, copyReceiver, receiverUrlEl));
copyManage.addEventListener('click', () => copyLink(currentLinks.manage, copyManage, manageUrlEl));

/* ---------- 分享图片（带二维码的宣传图） ---------- */

const shareLayer = $('shareLayer');
const shareScrim = $('shareScrim');
const shareImage = $('shareImage');
const shareDownload = $('shareDownload');
const shareClose = $('shareClose');
const shareOpenTab = $('shareOpenTab');
const shareLabel = shareReceiver.querySelector('[data-share-label]');
let shareObjectUrl = '';
let shareReturnFocus = null;
let shareBusy = false;

function triggerBlobDownload(url, filename) {
  try {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } catch (error) {
    console.error('[nz2508-private] auto download failed', error);
  }
}

function closeShareLayer() {
  if (shareLayer.hidden) return;
  shareLayer.hidden = true;
  document.body.classList.remove('pvt-modal-open');
  if (shareReturnFocus && typeof shareReturnFocus.focus === 'function') {
    shareReturnFocus.focus({ preventScroll: true });
  }
  shareReturnFocus = null;
  if (shareObjectUrl) {
    URL.revokeObjectURL(shareObjectUrl);
    shareObjectUrl = '';
  }
  shareImage.removeAttribute('src');
  if (shareDownload) shareDownload.setAttribute('href', '#');
  if (shareOpenTab) shareOpenTab.setAttribute('href', '#');
}

function shareFileName(name) {
  const safe = String(name || '')
    .trim()
    .replace(/[\\/:*?"<>|\s]+/g, '-')
    .slice(0, 20);
  return safe ? `nz2508-private-${safe}.png` : 'nz2508-private.png';
}

function setShareBusy(busy) {
  shareBusy = busy;
  if (shareReceiver) shareReceiver.disabled = busy;
  if (shareLabel) shareLabel.textContent = busy ? '正在生成…' : '保存为图片';
}

async function openShareImage() {
  if (shareBusy) return;
  if (!currentLinks.receiver) {
    toast('还没有生成接收者链接，请先发送一条悄悄话', 'error');
    return;
  }
  setShareBusy(true);
  try {
    const blob = await createNoteShareBlob({
      recipientName: currentNote.recipientName,
      url: currentLinks.receiver,
    });
    const filename = shareFileName(currentNote.recipientName);
    if (shareObjectUrl) URL.revokeObjectURL(shareObjectUrl);
    shareObjectUrl = URL.createObjectURL(blob);
    shareImage.src = shareObjectUrl;
    shareDownload.href = shareObjectUrl;
    shareDownload.download = filename;
    shareOpenTab.href = shareObjectUrl;
    shareReturnFocus = document.activeElement;
    shareLayer.hidden = false;
    document.body.classList.add('pvt-modal-open');
    shareClose.focus({ preventScroll: true });
    // 预览弹窗打开后直接开始下载；如果环境阻止下载，弹窗里还可以长按或另存为
    window.setTimeout(() => triggerBlobDownload(shareObjectUrl, filename), 80);
  } catch (error) {
    console.error('[nz2508-private] share image failed', error);
    toast((error && error.message) || '生成图片失败了，请稍后再试。', 'error');
  } finally {
    setShareBusy(false);
  }
}

shareReceiver.addEventListener('click', openShareImage);
shareClose.addEventListener('click', closeShareLayer);
shareScrim.addEventListener('click', closeShareLayer);
shareDownload.addEventListener('click', () => toast('开始下载图片'));
shareImage.addEventListener('error', () => toast('图片显示失败，请再多点一次“保存为图片”', 'error'));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeShareLayer();
});

againBtn.addEventListener('click', () => {
  recipientNameInput.value = '';
  contentEditor.clear();
  showComposeError('');
  currentLinks.receiver = '';
  currentLinks.manage = '';
  showSection('compose');
  window.setTimeout(() => recipientNameInput.focus({ preventScroll: true }), 30);
});

/* ---------- 查看 / 管理视图的公共渲染 ---------- */

const viewBody = $('viewBody');
const manageBody = $('manageBody');

function renderLoading(container, text) {
  container.innerHTML = `<div class="pvt-card pvt-card--center"><div class="pvt-loading"><span class="spinner" aria-hidden="true"></span><span>${esc(text)}</span></div></div>`;
}

function renderStateCard(container, iconName, title, text) {
  container.innerHTML = `
    <div class="pvt-card pvt-card--center">
      <div class="wall-state">
        <span class="wall-state__icon" aria-hidden="true"><span data-icon="${iconName}"></span></span>
        <h3 class="wall-state__title">${esc(title)}</h3>
        <p class="wall-state__text">${esc(text)}</p>
        <div class="pvt-state-actions">
          <a class="btn btn--secondary btn--small" href="/private/">
            <span class="btn__icon" data-icon="edit" aria-hidden="true"></span>
            <span>我也写一条悄悄话</span>
          </a>
        </div>
      </div>
    </div>`;
  hydrateIcons(container);
}

function renderRetryCard(container, retry) {
  container.innerHTML = `
    <div class="pvt-card pvt-card--center">
      <div class="wall-state">
        <span class="wall-state__icon" aria-hidden="true"><span data-icon="alert"></span></span>
        <h3 class="wall-state__title">悄悄话暂时没有打开</h3>
        <p class="wall-state__text">网络好像开小差了，检查一下网络后再试试。</p>
        <div class="pvt-state-actions">
          <button class="btn btn--primary btn--small" type="button" data-act="retry">
            <span class="btn__icon" data-icon="refresh" aria-hidden="true"></span>
            <span>重新加载</span>
          </button>
        </div>
      </div>
    </div>`;
  hydrateIcons(container);
  const button = container.querySelector('[data-act="retry"]');
  if (button) button.addEventListener('click', retry);
}

/* ---------- 接收者查看视图 ---------- */

function renderViewer(data) {
  const state = data && data.state;
  if (state === 'expired') {
    renderStateCard(viewBody, 'clock', '这条悄悄话已过期', '链接已经超过有效期，内容不再显示。');
    return;
  }
  if (state === 'revoked') {
    renderStateCard(viewBody, 'lock', '这条悄悄话已被撤回', '发送者已经撤回了这条悄悄话。');
    return;
  }
  if (state !== 'ok') {
    renderStateCard(viewBody, 'lock', '这条悄悄话不存在', '链接可能不完整，或者已被删除。');
    return;
  }
  const role = normalizeRole(data.senderRole);
  const meta = ROLES[role];
  viewBody.innerHTML = `
    <article class="pvt-letter">
      <p class="pvt-letter__to">
        <span class="pvt-letter__to-icon" data-icon="send" aria-hidden="true"></span>
        致 <span class="pvt-letter__to-name">${esc(data.recipientName)}</span>
      </p>
      <div class="pvt-letter__content markdown-body">${renderMarkdown(data.content)}</div>
      <div class="pvt-letter__sign">
        <span class="pvt-avatar pvt-avatar--${role}" aria-hidden="true"><span data-icon="${meta.icon}"></span></span>
        <div class="pvt-sign-body">
          <span class="pvt-sign-name">来自 ${esc(data.senderName)}</span>
          ${roleChipHtml(role)}
        </div>
      </div>
      <div class="pvt-letter__meta">
        <span class="pvt-meta-item"><span data-icon="clock" aria-hidden="true"></span>${esc(formatMonthDay(Number(data.createdAt)))}</span>
        <span class="pvt-meta-item"><span data-icon="lock" aria-hidden="true"></span>${esc(formatTtl(data.expiresAt))}</span>
      </div>
      <div class="pvt-actions">
        <a class="btn btn--secondary" href="/private/">
          <span class="btn__icon" data-icon="edit" aria-hidden="true"></span>
          <span>我也写一条悄悄话</span>
        </a>
      </div>
    </article>`;
  hydrateIcons(viewBody);
}

async function loadViewer(token) {
  renderLoading(viewBody, '正在打开悄悄话…');
  try {
    const data = await apiPost({ action: 'view', token });
    renderViewer(data);
  } catch (error) {
    if (error.status === 404 || error.code === 'NOTE_NOT_FOUND') {
      renderStateCard(viewBody, 'lock', '这条悄悄话不存在', '链接可能不完整，或者已被删除。');
    } else {
      renderRetryCard(viewBody, () => loadViewer(token));
    }
  }
}

/* ---------- 发送者管理视图 ---------- */

async function handleRevoke(token, button) {
  const confirmed = await openConfirm({
    title: '撤回这条悄悄话？',
    text: '撤回后双方链接都会失效，内容将不再显示，且无法恢复。',
    confirmLabel: '确认撤回',
    icon: 'trash',
  });
  if (!confirmed) return;
  button.disabled = true;
  try {
    await apiPost({ action: 'revoke', token });
    toast('已撤回');
    renderStateCard(manageBody, 'lock', '这条悄悄话已被撤回', '这条悄悄话已经撤回，内容不再显示。');
  } catch (error) {
    button.disabled = false;
    toast(error.message || '撤回失败了，请稍后再试。', 'error');
  }
}

function renderManager(data, token) {
  const state = data && data.state;
  if (state === 'expired') {
    renderStateCard(manageBody, 'clock', '这条悄悄话已过期', '链接已经超过有效期，内容不再显示。');
    return;
  }
  if (state === 'revoked') {
    renderStateCard(manageBody, 'lock', '这条悄悄话已被撤回', '这条悄悄话已经撤回，内容不再显示。');
    return;
  }
  if (state !== 'ok') {
    renderStateCard(manageBody, 'lock', '这条悄悄话不存在', '链接可能不完整，或者已被删除。');
    return;
  }
  const viewedAt = Number(data.viewedAt);
  const seen = Number.isFinite(viewedAt) && viewedAt > 0;
  const statusHtml = seen
    ? `<span class="pvt-status pvt-status--seen"><span data-icon="eye" aria-hidden="true"></span>对方已查看 · ${esc(formatMonthDay(viewedAt))}</span>`
    : `<span class="pvt-status pvt-status--wait"><span data-icon="eye" aria-hidden="true"></span>对方还未查看</span>`;

  manageBody.innerHTML = `
    <article class="pvt-letter">
      <div class="pvt-manage__head">
        <p class="pvt-letter__to">
          <span class="pvt-letter__to-icon" data-icon="bookmark" aria-hidden="true"></span>
          致 <span class="pvt-letter__to-name">${esc(data.recipientName)}</span>
        </p>
        ${statusHtml}
      </div>
      <div class="pvt-letter__content markdown-body">${renderMarkdown(data.content)}</div>
      <div class="pvt-letter__meta">
        <span class="pvt-meta-item"><span data-icon="clock" aria-hidden="true"></span>${esc(formatMonthDay(Number(data.createdAt)))}</span>
        <span class="pvt-meta-item"><span data-icon="lock" aria-hidden="true"></span>${esc(formatTtl(data.expiresAt))}</span>
      </div>
      <div class="pvt-actions">
        <button class="btn btn--secondary pvt-btn-danger" id="revokeBtn" type="button">
          <span class="btn__icon" data-icon="trash" aria-hidden="true"></span>
          <span>撤回这条悄悄话</span>
        </button>
        <a class="btn btn--secondary" href="/private/">
          <span class="btn__icon" data-icon="edit" aria-hidden="true"></span>
          <span>我也写一条悄悄话</span>
        </a>
      </div>
      <p class="pvt-note">
        <span data-icon="lock" aria-hidden="true"></span>
        <span>这个管理链接只有你能打开，不要转发给别人。</span>
      </p>
    </article>`;
  hydrateIcons(manageBody);

  const revokeBtn = $('revokeBtn');
  if (revokeBtn) revokeBtn.addEventListener('click', () => handleRevoke(token, revokeBtn));
}

async function loadManager(token) {
  renderLoading(manageBody, '正在打开悄悄话…');
  try {
    const data = await apiPost({ action: 'manage_get', token });
    renderManager(data, token);
  } catch (error) {
    if (error.status === 404 || error.code === 'NOTE_NOT_FOUND') {
      renderStateCard(manageBody, 'lock', '这条悄悄话不存在', '链接可能不完整，或者已被删除。');
    } else {
      renderRetryCard(manageBody, () => loadManager(token));
    }
  }
}

/* ---------- 启动：根据地址栏参数决定视图 ---------- */

const params = new URLSearchParams(window.location.search);
const viewToken = (params.get('view') || '').trim();
const manageToken = (params.get('manage') || '').trim();

if (viewToken) {
  showSection('view');
  loadViewer(viewToken);
} else if (manageToken) {
  showSection('manage');
  loadManager(manageToken);
} else {
  showSection('compose');
}
