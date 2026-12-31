/**
 * NZ2508 · 留言管理台
 * 登录、删除留言、删除回复、以管理员身份回复，统一调用 /api/messages.php
 */

import { renderMarkdown } from '/shared/markdown.js';
import { createMarkdownEditor } from '/shared/md-editor.js';

const API_URL = '/api/messages.php';
const THEME_KEY = 'nz2508-theme';

const ROLES = {
  student: { label: '学生', icon: 'graduation' },
  teacher: { label: '老师', icon: 'bookOpen' },
  guest: { label: '客串', icon: 'user' },
};

const ICONS = {
  sun: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
  moon: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 15.5A8.5 8.5 0 1 1 8.5 3.5a7 7 0 0 0 12 12z"/></svg>',
  search: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>',
  close: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  shield: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v6c0 4.4 2.9 7.6 7 9 4.1-1.4 7-4.6 7-9V6z"/><path d="m9.2 11.8 2 2 3.8-4"/></svg>',
  lock: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>',
  check: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.2 12.4 2.6 2.6 5-5.6"/></svg>',
  alert: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.2M12 16.3h.01"/></svg>',
  arrowRight: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>',
  chat: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.8 9.8 0 0 1-3.3-.6L3.5 21l1.8-4.4A8.2 8.2 0 0 1 3.6 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5z"/></svg>',
  reply: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h9.5A7.5 7.5 0 0 1 21 16.5V19"/></svg>',
  trash: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2M6.5 7l1 11.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5L18 7M10 11v6M14 11v6"/></svg>',
  heart: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 3.3c0 5.4-7.5 10-7.5 10z"/></svg>',
  clock: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5.2l3.4 2"/></svg>',
  refresh: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.5a8 8 0 1 0-2.4 5.9M20 5.5v6h-6"/></svg>',
  link: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M13.5 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>',
  graduation: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9.2 12 5l9 4.2-9 4.2z"/><path d="M7 11.3v4.2c0 1.6 2.2 2.8 5 2.8s5-1.2 5-2.8v-4.2"/></svg>',
  bookOpen: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5.5c3-1 6-.5 9 1.5 3-2 6-2.5 9-1.5v13c-3-1-6-.5-9 1.5-3-2-6-2.5-9-1.5z"/><path d="M12 7v13"/></svg>',
  user: '<svg class="adm-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c0-3.4 3.4-6 7.5-6s7.5 2.6 7.5 6"/></svg>',
};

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

function formatTime(ms, { full = false } = {}) {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const date = new Date(ms + 8 * 60 * 60 * 1000);
  const ymd = `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
  const hm = `${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}`;
  if (full) return `${ymd} ${hm}:${pad2(date.getUTCSeconds())}`;
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日 ${hm}`;
}

function storageGet(key) {
  try {
    return sessionStorage.getItem(key) || '';
  } catch (error) {
    return '';
  }
}

function storageSet(key, value) {
  try {
    sessionStorage.setItem(key, value);
  } catch (error) {
    /* 无痕模式或禁用存储时忽略 */
  }
}

function storageRemove(key) {
  try {
    sessionStorage.removeItem(key);
  } catch (error) {
    /* 忽略 */
  }
}

/* 登录状态现在保存在服务端写入的 Cookie 里（HttpOnly），下面两个小工具只用来清掉旧版本残留的 sessionStorage */
function clearLegacySession() {
  storageRemove('nz2508-admin-token');
}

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

/* ---------- 状态 ---------- */

const state = {
  token: '',
  messages: [],
  meta: null,
  query: '',
  role: 'all',
  sort: 'newest',
  loaded: false,
  openForms: new Set(),
  drafts: new Map(),
  editors: new Map(),
  highlightId: '',
  highlightReplyId: '',
  highlightTimer: 0,
};

const loginView = $('loginView');
const dashView = $('dashView');
const loginForm = $('loginForm');
const passwordInput = $('adminPassword');
const loginError = $('loginError');
const loginSubmit = $('loginSubmit');
const listEl = $('adminList');
const stateEl = $('adminState');
const countEl = $('adminCount');
const searchInput = $('adminSearch');
const searchClear = $('adminSearchClear');
const toastRoot = $('toastRoot');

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

async function apiRead() {
  let response;
  try {
    response = await fetch(API_URL, { cache: 'no-store' });
  } catch (error) {
    const networkError = new Error('网络好像开小差了，请检查网络后再试。');
    networkError.status = 0;
    throw networkError;
  }
  return requestJson(response);
}

/* ---------- 数据整理 ---------- */

function msOf(raw) {
  const direct = Number(raw && raw.createdAtMs);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const parsed = Date.parse((raw && raw.createdAt) || '');
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeReply(raw) {
  const role = ['student', 'teacher', 'guest'].includes(raw && raw.role) ? raw.role : 'guest';
  return {
    id: String((raw && raw.id) || ''),
    role,
    name: String((raw && raw.name) || '匿名'),
    content: String((raw && raw.content) || ''),
    createdAt: String((raw && raw.createdAt) || ''),
    ms: msOf(raw),
    fromAdmin: Boolean(raw && raw.fromAdmin),
  };
}

function normalizeMessage(raw) {
  const role = ['student', 'teacher', 'guest'].includes(raw && raw.role) ? raw.role : 'guest';
  const likes = Number(raw && raw.likes);
  return {
    id: String((raw && raw.id) || ''),
    role,
    name: String((raw && raw.name) || '匿名'),
    content: String((raw && raw.content) || ''),
    createdAt: String((raw && raw.createdAt) || ''),
    ms: msOf(raw),
    likes: Number.isFinite(likes) && likes > 0 ? Math.floor(likes) : 0,
    replies: Array.isArray(raw && raw.replies) ? raw.replies.map(normalizeReply) : [],
  };
}

/* ---------- 轻提示与确认弹窗 ---------- */

function toast(message, tone = 'ok') {
  const item = document.createElement('div');
  item.className = `adm-toast adm-toast--${tone === 'error' ? 'error' : 'ok'}`;
  item.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  item.innerHTML = `<span class="adm-toast__icon" data-icon="${tone === 'error' ? 'alert' : 'check'}" aria-hidden="true"></span><span class="adm-toast__text">${esc(message)}</span>`;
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

function openConfirm({ title, text, confirmLabel = '删除', icon = 'trash' }) {
  confirmIcon.innerHTML = ICONS[icon] || ICONS.trash;
  confirmTitle.textContent = title;
  confirmText.textContent = text;
  confirmOk.textContent = confirmLabel;
  confirmReturnFocus = document.activeElement;
  confirmLayer.hidden = false;
  document.body.classList.add('adm-modal-open');
  confirmCancel.focus({ preventScroll: true });
  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

function closeConfirm(result) {
  if (confirmLayer.hidden) return;
  confirmLayer.hidden = true;
  document.body.classList.remove('adm-modal-open');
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

/* ---------- 登录 ---------- */

function setLoginError(message) {
  if (!message) {
    loginError.hidden = true;
    loginError.textContent = '';
    return;
  }
  loginError.hidden = false;
  loginError.textContent = message;
}

function setLoginBusy(busy) {
  loginSubmit.disabled = busy;
  passwordInput.disabled = busy;
  loginSubmit.innerHTML = busy
    ? '<span class="spinner" aria-hidden="true"></span><span>正在登录…</span>'
    : `${'<span class="btn__icon btn__icon--left" data-icon="shield" aria-hidden="true"></span>'}<span>进入管理台</span><span class="btn__icon btn__icon--right" data-icon="arrowRight" aria-hidden="true"></span>`;
  hydrateIcons(loginSubmit);
}

function showLogin(message = '') {
  dashView.hidden = true;
  loginView.hidden = false;
  setLoginError(message);
  window.setTimeout(() => passwordInput.focus({ preventScroll: true }), 30);
}

function showDash() {
  loginView.hidden = true;
  dashView.hidden = false;
  setLoginError('');
}

function clearSession() {
  clearLegacySession();
  state.token = '';
  state.messages = [];
  state.meta = null;
  state.loaded = false;
  state.query = '';
  state.role = 'all';
  state.sort = 'newest';
  state.openForms.clear();
  state.drafts.clear();
  searchInput.value = '';
  searchClear.hidden = true;
  syncFilterTabs();
}

function handleAuthError(error) {
  if (error.status !== 401) return false;
  clearSession();
  showLogin(error.code === 'ADMIN_EXPIRED' ? '登录已过期，请重新登录。' : error.message || '请重新登录。');
  return true;
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const password = passwordInput.value;
  if (!password) {
    setLoginError('请输入管理密码。');
    passwordInput.focus();
    return;
  }
  setLoginError('');
  setLoginBusy(true);
  try {
    const data = await apiPost({ action: 'admin_login', password });
    if (!data || !data.expiresAt) throw new Error('登录状态异常，请重试。');
    state.token = '';
    clearLegacySession();
    passwordInput.value = '';
    showDash();
    toast('登录成功，欢迎回来');
    await loadMessages();
  } catch (error) {
    setLoginError(error.message || '登录没有成功，请稍后再试。');
    passwordInput.focus();
  } finally {
    setLoginBusy(false);
  }
});

/* ---------- 读取与渲染 ---------- */

function syncFilterTabs() {
  document.querySelectorAll('#roleTabs [data-role]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.role === state.role));
  });
  document.querySelectorAll('#sortTabs [data-sort]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.sort === state.sort));
  });
}

function renderStats() {
  const replies = state.messages.reduce((sum, m) => sum + m.replies.length, 0);
  const likes = state.messages.reduce((sum, m) => sum + m.likes, 0);
  let latest = 0;
  state.messages.forEach((m) => {
    if (m.ms > latest) latest = m.ms;
    m.replies.forEach((r) => {
      if (r.ms > latest) latest = r.ms;
    });
  });
  if (!latest && state.meta && state.meta.updatedAt) {
    const parsed = Date.parse(state.meta.updatedAt);
    if (Number.isFinite(parsed)) latest = parsed;
  }
  $('statMessages').textContent = String(state.messages.length);
  $('statReplies').textContent = String(replies);
  $('statLikes').textContent = String(likes);
  $('statUpdated').textContent = latest ? formatTime(latest) : '--';
}

function visibleMessages() {
  const terms = state.query
    .trim()
    .toLocaleLowerCase()
    .split(/\s+/u)
    .filter(Boolean);
  const filtered = state.messages.filter((message) => {
    if (state.role !== 'all' && message.role !== state.role) return false;
    if (!terms.length) return true;
    const roleLabel = ROLES[message.role] ? ROLES[message.role].label : '';
    const haystack = [
      message.name,
      message.content,
      roleLabel,
      ...message.replies.map((reply) => `${reply.name} ${reply.content}`),
    ]
      .join('\n')
      .toLocaleLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
  const sorted = [...filtered];
  if (state.sort === 'oldest') {
    sorted.sort((a, b) => a.ms - b.ms);
  } else if (state.sort === 'hot') {
    const score = (m) => m.likes + m.replies.length * 2;
    sorted.sort((a, b) => score(b) - score(a) || b.ms - a.ms);
  } else {
    sorted.sort((a, b) => b.ms - a.ms);
  }
  return sorted;
}

function stateHtml(iconName, title, text) {
  return `<div class="wall-state"><span class="wall-state__icon" aria-hidden="true"><span data-icon="${iconName}"></span></span><h3 class="wall-state__title">${esc(title)}</h3><p class="wall-state__text">${esc(text)}</p></div>`;
}

function skeletonHtml() {
  return Array.from({ length: 3 })
    .map(
      () => `
      <div class="skeleton-card">
        <div class="skeleton-head">
          <span class="skeleton skeleton--avatar"></span>
          <span class="skeleton-lines">
            <span class="skeleton skeleton--line skeleton--short"></span>
            <span class="skeleton skeleton--line adm-skeleton--name"></span>
          </span>
        </div>
        <span class="skeleton skeleton--line"></span>
        <span class="skeleton skeleton--line skeleton--short"></span>
        <span class="skeleton-foot">
          <span class="skeleton skeleton--pill"></span>
          <span class="skeleton skeleton--pill"></span>
        </span>
      </div>`,
    )
    .join('');
}

function renderListLoading() {
  stateEl.hidden = true;
  listEl.hidden = false;
  listEl.setAttribute('aria-busy', 'true');
  listEl.innerHTML = skeletonHtml();
  countEl.textContent = '正在读取留言…';
}

function renderError(message) {
  listEl.hidden = true;
  listEl.setAttribute('aria-busy', 'false');
  listEl.innerHTML = '';
  stateEl.hidden = false;
  stateEl.innerHTML = stateHtml('alert', '留言暂时没有加载出来', message || '可能是网络开小差了，请稍后再试。');
  hydrateIcons(stateEl);
  countEl.textContent = '读取留言失败';
}

function replyHtml(reply) {
  const role = ROLES[reply.role] ? reply.role : 'guest';
  const roleMeta = ROLES[role];
  const fresh = state.highlightReplyId === reply.id ? ' is-fresh' : '';
  const time = formatTime(reply.ms);
  const chip = reply.fromAdmin
    ? ''
    : `<span class="role-chip role-chip--${role}">${ICONS[roleMeta.icon]}${roleMeta.label}</span>`;
  return `
    <div class="msg-reply${fresh}" data-reply-id="${esc(reply.id)}">
      <div class="msg-reply__head">
        <span class="msg-reply__name">${esc(reply.name)}</span>
        ${chip}
        <time class="msg-reply__time" datetime="${esc(reply.createdAt)}" title="${esc(formatTime(reply.ms, { full: true }))}">${esc(time)}</time>
      </div>
      <div class="adm-reply__body">
        <div class="msg-reply__content adm-reply__text markdown-body">${renderMarkdown(reply.content)}</div>
        <button class="adm-del-reply" type="button" data-act="delete-reply" aria-label="删除这条回复" title="删除这条回复">
          <span data-icon="trash" aria-hidden="true"></span>
          <span>删除</span>
        </button>
      </div>
    </div>`;
}

function messageCardHtml(message) {
  const role = ROLES[message.role] ? message.role : 'guest';
  const roleMeta = ROLES[role];
  const fresh = state.highlightId === message.id ? ' is-fresh' : '';
  const open = state.openForms.has(message.id);
  const draft = state.drafts.get(message.id) || '';
  const repliesHtml = message.replies.length
    ? message.replies.map(replyHtml).join('')
    : '<p class="adm-replies__empty">还没有回复</p>';
  return `
    <article class="msg-card adm-card${fresh}" role="listitem" data-id="${esc(message.id)}">
      <div class="msg-head">
        <span class="avatar avatar--${role}" aria-hidden="true"><span data-icon="${roleMeta.icon}"></span></span>
        <div class="msg-who">
          <div class="msg-name-line">
            <span class="msg-name" title="${esc(message.name)}">${esc(message.name)}</span>
            <span class="role-chip role-chip--${role}">${ICONS[roleMeta.icon]}${roleMeta.label}</span>
          </div>
          <time class="msg-time" datetime="${esc(message.createdAt)}" title="${esc(formatTime(message.ms, { full: true }))}">${esc(formatTime(message.ms))}</time>
        </div>
        <span class="adm-likes" title="点赞数">
          <span data-icon="heart" aria-hidden="true"></span>${message.likes}
        </span>
      </div>
      <div class="msg-content adm-content markdown-body">${renderMarkdown(message.content)}</div>
      <div class="msg-replies">${repliesHtml}</div>
      <div class="adm-card__actions">
        <button class="btn btn--secondary btn--small" type="button" data-act="reply-toggle" aria-expanded="${open}">
          <span class="btn__icon" data-icon="chat" aria-hidden="true"></span>
          <span>${open ? '收起回复' : '回复'}</span>
        </button>
        <button class="btn btn--secondary btn--small adm-btn-danger" type="button" data-act="delete-message">
          <span class="btn__icon" data-icon="trash" aria-hidden="true"></span>
          <span>删除留言</span>
        </button>
      </div>
      <form class="adm-reply-form" novalidate${open ? '' : ' hidden'}>
        <label class="sr-only" for="reply-${esc(message.id)}">回复内容</label>
        <textarea id="reply-${esc(message.id)}" rows="3" maxlength="500" placeholder="以管理员身份回复这条留言…">${esc(draft)}</textarea>
        <div class="adm-reply-form__foot">
          <span class="adm-reply-form__hint">将以「管理员」身份发布，最多 500 字</span>
          <div class="adm-reply-form__btns">
            <button class="btn btn--secondary btn--small" type="button" data-act="reply-cancel">取消</button>
            <button class="btn btn--primary btn--small" type="submit">发布回复</button>
          </div>
        </div>
      </form>
    </article>`;
}

function destroyEditors() {
  state.editors.forEach((editor) => editor.destroy());
  state.editors.clear();
}

function mountReplyEditors() {
  listEl.querySelectorAll('.adm-reply-form').forEach((form) => {
    if (form.hidden) return;
    const card = form.closest('[data-id]');
    if (!card) return;
    const messageId = card.dataset.id;
    const textarea = form.querySelector('textarea');
    if (!textarea || form.querySelector('.md-editor')) return;
    const editor = createMarkdownEditor({
      textarea,
      compact: true,
      maxLength: 500,
      minHeight: 110,
      hint: '支持 Markdown · 最多 500 字',
      onChange: (value) => state.drafts.set(messageId, value),
    });
    state.editors.set(messageId, editor);
  });
}

function renderList() {
  destroyEditors();
  const visible = visibleMessages();
  const totalReplies = state.messages.reduce((sum, m) => sum + m.replies.length, 0);

  if (!state.messages.length) {
    listEl.hidden = true;
    listEl.setAttribute('aria-busy', 'false');
    listEl.innerHTML = '';
    stateEl.hidden = false;
    stateEl.innerHTML = stateHtml('chat', '还没有留言', '当同学在留言墙留下第一条祝福后，它会出现在这里。');
    hydrateIcons(stateEl);
    countEl.textContent = '共 0 条留言';
    return;
  }

  if (!visible.length) {
    listEl.hidden = true;
    listEl.setAttribute('aria-busy', 'false');
    listEl.innerHTML = '';
    stateEl.hidden = false;
    stateEl.innerHTML = stateHtml('search', '没有符合条件的留言', '换一个关键词，或者把身份筛选切回「全部」再试试。');
    hydrateIcons(stateEl);
    countEl.textContent = `筛选出 0 条留言 · 共 ${state.messages.length} 条`;
    return;
  }

  stateEl.hidden = true;
  stateEl.innerHTML = '';
  listEl.hidden = false;
  listEl.setAttribute('aria-busy', 'false');
  listEl.innerHTML = visible.map(messageCardHtml).join('');
  hydrateIcons(listEl);
  mountReplyEditors();

  const filtering = Boolean(state.query.trim()) || state.role !== 'all';
  countEl.textContent = filtering
    ? `筛选出 ${visible.length} 条留言 · 共 ${state.messages.length} 条 · ${totalReplies} 条回复`
    : `共 ${state.messages.length} 条留言 · ${totalReplies} 条回复`;
}

function renderAll() {
  renderStats();
  renderList();
}

function flashHighlight() {
  window.clearTimeout(state.highlightTimer);
  state.highlightTimer = window.setTimeout(() => {
    state.highlightId = '';
    state.highlightReplyId = '';
    listEl.querySelectorAll('.is-fresh').forEach((el) => el.classList.remove('is-fresh'));
  }, 2800);
}

function rerenderList({ focusReplyFor = '', caretToEnd = true } = {}) {
  renderList();
  if (!focusReplyFor) return;
  const card = listEl.querySelector(`[data-id="${focusReplyFor}"]`);
  if (!card) return;
  const textarea = card.querySelector('.md-input');
  if (textarea) {
    textarea.focus({ preventScroll: false });
    if (caretToEnd) {
      const end = textarea.value.length;
      try {
        textarea.setSelectionRange(end, end);
      } catch (error) {
        /* 忽略 */
      }
    }
  }
}

async function loadMessages() {
  if (!state.loaded) {
    renderListLoading();
    dashView.hidden = false;
  }
  try {
    const data = await apiRead();
    state.messages = (Array.isArray(data.messages) ? data.messages : []).map(normalizeMessage);
    state.meta = data.meta && typeof data.meta === 'object' ? data.meta : null;
    state.loaded = true;
    syncFilterTabs();
    renderAll();
    return true;
  } catch (error) {
    if (!state.loaded) renderError(error.message);
    else toast(error.message || '刷新失败，请稍后再试。', 'error');
    return false;
  }
}

/* ---------- 管理操作 ---------- */

async function submitReply(messageId, form) {
  const textarea = form.querySelector('.md-input');
  const content = textarea.value.trim();
  if (!content) {
    toast('请先写点回复内容。', 'error');
    textarea.focus();
    return;
  }
  if (Array.from(content).length > 500) {
    toast('回复内容不能超过 500 个字。', 'error');
    textarea.focus();
    return;
  }
  const submitBtn = form.querySelector('button[type="submit"]');
  const originalHtml = submitBtn.innerHTML;
  submitBtn.disabled = true;
  submitBtn.innerHTML = '<span class="spinner" aria-hidden="true"></span><span>发布中…</span>';
  try {
    const data = await apiPost({ action: 'admin_reply', id: messageId, content });
    const message = state.messages.find((item) => item.id === messageId);
    const reply = normalizeReply(data.reply || {});
    if (message && reply.id) message.replies.push(reply);
    state.drafts.delete(messageId);
    state.openForms.delete(messageId);
    state.highlightId = messageId;
    state.highlightReplyId = reply.id;
    renderAll();
    flashHighlight();
    toast('回复已发布');
  } catch (error) {
    if (!handleAuthError(error)) {
      toast(error.message || '回复没有发布成功，请稍后再试。', 'error');
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalHtml;
    }
  }
}

async function deleteMessage(messageId) {
  const message = state.messages.find((item) => item.id === messageId);
  if (!message) return;
  const replyCount = message.replies.length;
  const confirmed = await openConfirm({
    title: '删除这条留言？',
    text:
      replyCount > 0
        ? `「${message.name}」的这条留言以及它的 ${replyCount} 条回复都会被永久移除，无法恢复。`
        : `「${message.name}」的这条留言会被永久移除，无法恢复。`,
    confirmLabel: '删除留言',
    icon: 'trash',
  });
  if (!confirmed) return;
  try {
    await apiPost({ action: 'admin_delete_message', id: messageId });
    state.messages = state.messages.filter((item) => item.id !== messageId);
    state.openForms.delete(messageId);
    state.drafts.delete(messageId);
    renderAll();
    toast('留言已删除');
  } catch (error) {
    if (!handleAuthError(error)) toast(error.message || '删除失败，请稍后再试。', 'error');
  }
}

async function deleteReply(messageId, replyId) {
  const message = state.messages.find((item) => item.id === messageId);
  if (!message) return;
  const reply = message.replies.find((item) => item.id === replyId);
  if (!reply) return;
  const confirmed = await openConfirm({
    title: '删除这条回复？',
    text: `「${reply.name}」的这条回复会被永久移除，留言本身会保留。`,
    confirmLabel: '删除回复',
    icon: 'trash',
  });
  if (!confirmed) return;
  try {
    await apiPost({ action: 'admin_delete_reply', id: messageId, replyId });
    message.replies = message.replies.filter((item) => item.id !== replyId);
    renderAll();
    toast('回复已删除');
  } catch (error) {
    if (!handleAuthError(error)) toast(error.message || '删除失败，请稍后再试。', 'error');
  }
}

/* ---------- 事件绑定 ---------- */

listEl.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-act]');
  if (!trigger) return;
  const card = trigger.closest('[data-id]');
  if (!card) return;
  const messageId = card.dataset.id;
  const act = trigger.dataset.act;

  if (act === 'reply-toggle') {
    if (state.openForms.has(messageId)) {
      state.openForms.delete(messageId);
      rerenderList();
    } else {
      state.openForms.add(messageId);
      rerenderList({ focusReplyFor: messageId });
    }
    return;
  }

  if (act === 'reply-cancel') {
    state.openForms.delete(messageId);
    state.drafts.delete(messageId);
    rerenderList();
    return;
  }

  if (act === 'delete-message') {
    deleteMessage(messageId);
    return;
  }

  if (act === 'delete-reply') {
    const replyEl = trigger.closest('[data-reply-id]');
    if (replyEl) deleteReply(messageId, replyEl.dataset.replyId);
  }
});

listEl.addEventListener('input', (event) => {
  const textarea = event.target.closest('.md-input');
  if (!textarea) return;
  const card = textarea.closest('[data-id]');
  if (!card) return;
  state.drafts.set(card.dataset.id, textarea.value);
});

listEl.addEventListener('submit', (event) => {
  const form = event.target.closest('.adm-reply-form');
  if (!form) return;
  event.preventDefault();
  const card = form.closest('[data-id]');
  if (card) submitReply(card.dataset.id, form);
});

searchInput.addEventListener('input', () => {
  state.query = searchInput.value;
  searchClear.hidden = !searchInput.value;
  renderList();
});

searchClear.addEventListener('click', () => {
  searchInput.value = '';
  state.query = '';
  searchClear.hidden = true;
  renderList();
  searchInput.focus();
});

document.querySelectorAll('#roleTabs [data-role]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.role = btn.dataset.role;
    syncFilterTabs();
    renderList();
  });
});

document.querySelectorAll('#sortTabs [data-sort]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.sort = btn.dataset.sort;
    syncFilterTabs();
    renderList();
  });
});

$('refreshBtn').addEventListener('click', async () => {
  const button = $('refreshBtn');
  button.disabled = true;
  const ok = await loadMessages();
  button.disabled = false;
  if (ok) toast('留言已是最新');
});

$('logoutBtn').addEventListener('click', async () => {
  const confirmed = await openConfirm({
    title: '退出登录？',
    text: '退出后需要重新输入管理密码才能继续管理留言。',
    confirmLabel: '退出登录',
    icon: 'lock',
  });
  if (!confirmed) return;
  try {
    await apiPost({ action: 'admin_logout' });
  } catch (error) {
    /* 即使请求失败也在前端退出登录 */
  }
  clearSession();
  renderStats();
  showLogin();
  toast('已退出登录');
});

/* ---------- 启动 ---------- */

async function boot() {
  hydrateIcons();
  applyThemeLabel();
  const nav = $('nav');
  if (nav) nav.style.setProperty('--nav-progress', '1');

  syncFilterTabs();
  $('statUpdated').textContent = '--';

  clearLegacySession();
  state.token = '';
  try {
    await apiPost({ action: 'admin_check' });
    showDash();
    await loadMessages();
  } catch (error) {
    clearSession();
    const message =
      error && error.code === 'ADMIN_EXPIRED'
        ? '登录已过期，请重新登录。'
        : error && error.status === 0
          ? error.message || ''
          : '';
    showLogin(message);
  }
}

boot();
