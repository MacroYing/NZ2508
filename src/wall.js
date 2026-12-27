import { fetchMessages, setLike } from './api.js';
import { decorateEmoji } from './emoji.js';
import { icon } from './icons.js';
import { markdownToPlainText, renderMarkdown } from './markdown.js';
import { openReplySheet } from './reply.js';
import { ROLE_META, formatDateTime, roleChip, showToast } from './ui.js';

const LIKED_KEY = 'nz2508-liked';
const VISITOR_KEY = 'nz2508-visitor';
const REPLIES_PREVIEW = 2;
const SORT_KEYS = ['newest', 'oldest', 'hot'];

let fallbackVisitor = '';

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be unavailable; the in-memory state still works for this visit.
  }
}

function readLiked() {
  const value = readJSON(LIKED_KEY, []);
  return new Set(Array.isArray(value) ? value.map(String) : []);
}

function getVisitorId() {
  try {
    const existing = localStorage.getItem(VISITOR_KEY);
    if (existing) return existing;
    const created =
      window.crypto && typeof window.crypto.randomUUID === 'function'
        ? window.crypto.randomUUID()
        : `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    if (!fallbackVisitor) fallbackVisitor = `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    return fallbackVisitor;
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function messageTime(message) {
  const parsed = Date.parse(message.createdAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

function replyCount(message) {
  return Array.isArray(message.replies) ? message.replies.length : 0;
}

function sortMessages(messages, sort) {
  const copy = [...messages];
  if (sort === 'oldest') {
    copy.sort((a, b) => messageTime(a) - messageTime(b) || a.id.localeCompare(b.id));
  } else if (sort === 'hot') {
    copy.sort(
      (a, b) =>
        b.likes - a.likes ||
        replyCount(b) - replyCount(a) ||
        messageTime(b) - messageTime(a) ||
        a.id.localeCompare(b.id),
    );
  } else {
    copy.sort((a, b) => messageTime(b) - messageTime(a) || a.id.localeCompare(b.id));
  }
  return copy;
}

function searchText(message) {
  return `${message.name}\n${message.content}\n${markdownToPlainText(message.content)}`.toLocaleLowerCase();
}

function skeletonMarkup() {
  const card = `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-head">
        <span class="skeleton skeleton--avatar"></span>
        <span class="skeleton-lines">
          <span class="skeleton skeleton--line" style="width:42%"></span>
          <span class="skeleton skeleton--line skeleton--short" style="width:26%"></span>
        </span>
      </div>
      <span class="skeleton skeleton--line" style="width:94%"></span>
      <span class="skeleton skeleton--line" style="width:78%"></span>
      <span class="skeleton skeleton--line skeleton--short" style="width:46%"></span>
      <div class="skeleton-foot">
        <span class="skeleton skeleton--pill"></span>
        <span class="skeleton skeleton--pill skeleton--short"></span>
      </div>
    </div>`;
  return card.repeat(4);
}

function stateMarkup({ iconName, title, text, action = null, actionLabel = '', actionIcon = '' }) {
  const wrapper = element('div', 'wall-state');
  const iconEl = element('span', 'wall-state__icon');
  iconEl.setAttribute('aria-hidden', 'true');
  iconEl.innerHTML = icon(iconName);
  wrapper.appendChild(iconEl);
  wrapper.appendChild(element('h3', 'wall-state__title', title));
  wrapper.appendChild(element('p', 'wall-state__text', text));
  if (action) {
    const actions = element('div', 'wall-state__actions');
    const button = element('button', 'btn btn--secondary btn--small');
    button.type = 'button';
    button.dataset.stateAction = action;
    if (actionIcon) {
      const iconWrap = element('span');
      iconWrap.setAttribute('aria-hidden', 'true');
      iconWrap.innerHTML = icon(actionIcon);
      button.appendChild(iconWrap);
    }
    button.appendChild(element('span', '', actionLabel));
    actions.appendChild(button);
    wrapper.appendChild(actions);
  }
  return wrapper;
}

export function initWall() {
  const wall = document.getElementById('wall');
  const list = document.getElementById('wallList');
  const statePanel = document.getElementById('wallState');
  const countEl = document.getElementById('wallCount');
  const searchInput = document.getElementById('wallSearch');
  const searchClear = document.getElementById('wallSearchClear');
  const sortGroup = document.querySelector('.sort-tabs');
  if (!wall || !list || !statePanel || !countEl || !searchInput) return;

  const sortButtons = sortGroup ? Array.from(sortGroup.querySelectorAll('[data-sort]')) : [];
  const liked = readLiked();
  const state = {
    messages: [],
    query: '',
    sort: 'newest',
    expanded: new Set(),
    liked,
    pendingLikes: new Set(),
    loading: false,
    loaded: false,
    error: null,
    requestSeq: 0,
    abort: null,
    highlightId: '',
    highlightReplyId: '',
    highlightTimer: 0,
    pendingHighlight: null,
  };

  function updateLikedStorage() {
    writeJSON(LIKED_KEY, Array.from(state.liked));
  }

  function clearHighlightDom() {
    list.querySelectorAll('.msg-card.is-fresh, .msg-reply.is-fresh').forEach((node) => node.classList.remove('is-fresh'));
  }

  function scheduleHighlightClear() {
    window.clearTimeout(state.highlightTimer);
    state.highlightTimer = window.setTimeout(() => {
      clearHighlightDom();
      state.highlightId = '';
      state.highlightReplyId = '';
    }, 3400);
  }

  function setQuery(value) {
    state.query = value;
    searchInput.value = value;
    if (searchClear) searchClear.hidden = !value;
  }

  function setSort(sort, { focus = false } = {}) {
    if (!SORT_KEYS.includes(sort)) return;
    state.sort = sort;
    sortButtons.forEach((button) => {
      const active = button.dataset.sort === sort;
      button.setAttribute('aria-pressed', String(active));
      if (active && focus) button.focus({ preventScroll: true });
    });
  }

  function visibleMessages() {
    const terms = state.query.trim().toLocaleLowerCase().split(/\s+/u).filter(Boolean);
    const filtered = terms.length
      ? state.messages.filter((message) => {
          const text = searchText(message);
          return terms.every((term) => text.includes(term));
        })
      : state.messages;
    return sortMessages(filtered, state.sort);
  }

  function showLoading() {
    statePanel.hidden = true;
    list.hidden = false;
    list.setAttribute('aria-busy', 'true');
    list.innerHTML = skeletonMarkup();
    countEl.textContent = '正在读取留言…';
    if (searchClear) searchClear.hidden = !searchInput.value;
  }

  function showState(payload) {
    list.hidden = true;
    list.setAttribute('aria-busy', 'false');
    list.innerHTML = '';
    statePanel.hidden = false;
    statePanel.innerHTML = '';
    statePanel.appendChild(stateMarkup(payload));
  }

  function showError(error) {
    countEl.textContent = '留言暂时没有加载出来';
    showState({
      iconName: 'errorCircle',
      title: '留言暂时没有加载出来',
      text: error?.message || '可能是网络开小差了，请稍后再试。',
      action: 'retry',
      actionLabel: '重新加载',
      actionIcon: 'arrowReset',
    });
  }

  function makeReplyNode(reply) {
    const node = element('div', 'msg-reply');
    if (state.highlightReplyId && reply.id === state.highlightReplyId) node.classList.add('is-fresh');
    const head = element('div', 'msg-reply__head');
    head.appendChild(element('span', 'msg-reply__name', reply.name));
    head.appendChild(roleChip(reply.role));
    const time = element('time', 'msg-reply__time', formatDateTime(reply.createdAt));
    time.dateTime = reply.createdAt;
    time.title = formatDateTime(reply.createdAt, { full: true });
    head.appendChild(time);
    const content = element('div', 'msg-reply__content markdown-body');
    content.innerHTML = renderMarkdown(reply.content);
    decorateEmoji(content);
    node.append(head, content);
    return node;
  }

  function makeMessageNode(message, index, animate) {
    const card = element('article', 'msg-card');
    card.dataset.id = message.id;
    card.setAttribute('role', 'listitem');
    if (animate) {
      card.classList.add('is-entering');
      card.style.setProperty('--enter-index', String(Math.min(index, 10)));
    }
    if (state.highlightId && message.id === state.highlightId) card.classList.add('is-fresh');

    const meta = ROLE_META[message.role] || ROLE_META.guest;
    const head = element('div', 'msg-head');
    const avatar = element('span', `avatar avatar--${message.role in ROLE_META ? message.role : 'guest'}`);
    avatar.setAttribute('aria-hidden', 'true');
    avatar.innerHTML = icon(meta.icon);
    const who = element('div', 'msg-who');
    const nameLine = element('div', 'msg-name-line');
    const name = element('span', 'msg-name', message.name);
    name.title = message.name;
    nameLine.append(name, roleChip(message.role));
    const time = element('time', 'msg-time', formatDateTime(message.createdAt));
    time.dateTime = message.createdAt;
    time.title = formatDateTime(message.createdAt, { full: true });
    who.append(nameLine, time);
    head.append(avatar, who);

    const content = element('div', 'msg-content markdown-body');
    content.innerHTML = renderMarkdown(message.content);
    decorateEmoji(content);
    card.append(head, content);

    const replies = Array.isArray(message.replies) ? message.replies : [];
    if (replies.length) {
      const expanded = state.expanded.has(message.id);
      const repliesBox = element('div', 'msg-replies');
      const visibleReplies = expanded ? replies : replies.slice(0, REPLIES_PREVIEW);
      for (const reply of visibleReplies) repliesBox.appendChild(makeReplyNode(reply));
      if (replies.length > REPLIES_PREVIEW) {
        const toggle = element('button', 'msg-replies-toggle');
        toggle.type = 'button';
        toggle.dataset.action = 'toggle-replies';
        toggle.setAttribute('aria-expanded', String(expanded));
        toggle.innerHTML = `${icon(expanded ? 'chevronUp' : 'chevronDown')}<span>${
          expanded ? '收起回复' : `展开全部 ${replies.length} 条回复`
        }</span>`;
        repliesBox.appendChild(toggle);
      }
      card.appendChild(repliesBox);
    }

    const foot = element('div', 'msg-foot');
    const isLiked = state.liked.has(message.id);
    const isPending = state.pendingLikes.has(message.id);
    const likeButton = element(
      'button',
      `msg-action msg-action--like${isLiked ? ' is-liked' : ''}${isPending ? ' is-pending' : ''}`,
    );
    likeButton.type = 'button';
    likeButton.dataset.action = 'like';
    likeButton.dataset.messageId = message.id;
    likeButton.setAttribute('aria-pressed', String(isLiked));
    likeButton.setAttribute(
      'aria-label',
      `${isLiked ? '取消点赞' : '点赞'}，当前 ${message.likes} 个赞${isPending ? '，正在提交' : ''}`,
    );
    likeButton.title = isLiked ? '取消点赞' : '为这条留言点个赞';
    likeButton.innerHTML = `${icon(isLiked ? 'likeFilled' : 'like')}<span>${isLiked ? '已赞' : '点赞'}</span><span class="msg-action__count">${message.likes}</span>`;

    const replyCountValue = replies.length;
    const replyButton = element('button', 'msg-action msg-action--reply');
    replyButton.type = 'button';
    replyButton.dataset.action = 'reply';
    replyButton.dataset.messageId = message.id;
    replyButton.setAttribute('aria-label', `回复这条留言，当前 ${replyCountValue} 条回复`);
    replyButton.title = '回复这条留言';
    replyButton.innerHTML = `${icon('chat')}<span>回复</span>${
      replyCountValue ? `<span class="msg-action__count">${replyCountValue}</span>` : ''
    }`;
    foot.append(likeButton, replyButton);
    card.appendChild(foot);
    return card;
  }

  function focusCardControl(messageId, action) {
    requestAnimationFrame(() => {
      const card = Array.from(list.children).find((child) => child.dataset.id === messageId);
      if (!card) return;
      let target = null;
      if (action === 'like') target = card.querySelector('.msg-action--like');
      else if (action === 'reply') target = card.querySelector('.msg-action--reply');
      else if (action === 'toggle') target = card.querySelector('[data-action="toggle-replies"]');
      if (target) target.focus({ preventScroll: true });
    });
  }

  function updateCount(shown, total) {
    const query = state.query.trim();
    countEl.textContent = query ? `找到 ${shown} 条留言 · 共 ${total} 条` : `共 ${total} 条留言`;
  }

  function applyView({ animate = false, focus = null } = {}) {
    list.setAttribute('aria-busy', 'false');
    const visible = visibleMessages();
    updateCount(visible.length, state.messages.length);
    if (!state.messages.length) {
      showState({
        iconName: 'gift',
        title: '还没有留言',
        text: '来做第一个写下新年祝福的人吧。',
        action: 'compose',
        actionLabel: '写第一条留言',
        actionIcon: 'edit',
      });
      return;
    }
    if (!visible.length) {
      showState({
        iconName: 'search',
        title: '没有找到相关留言',
        text: '换一个关键词试试，或者清空搜索看看全部祝福。',
        action: 'clear-search',
        actionLabel: '清空搜索',
        actionIcon: 'close',
      });
      return;
    }
    statePanel.hidden = true;
    statePanel.innerHTML = '';
    list.hidden = false;
    const fragment = document.createDocumentFragment();
    visible.forEach((message, index) => fragment.appendChild(makeMessageNode(message, index, animate)));
    list.replaceChildren(fragment);
    if (focus) focusCardControl(focus.id, focus.action);
  }

  async function loadMessages({ soft = false } = {}) {
    if (state.abort) state.abort.abort();
    const controller = new AbortController();
    state.abort = controller;
    const seq = ++state.requestSeq;
    state.loading = true;
    state.error = null;
    if (!soft || !state.messages.length) showLoading();
    else list.setAttribute('aria-busy', 'true');
    try {
      const messages = await fetchMessages({ signal: controller.signal });
      if (seq !== state.requestSeq) return;
      state.messages = messages;
      state.loading = false;
      state.loaded = true;
      state.abort = null;
      let fresh = null;
      if (state.pendingHighlight) {
        const pending = state.pendingHighlight;
        state.pendingHighlight = null;
        const target = messages.find((message) => message.id === pending.id);
        if (target) {
          const replies = Array.isArray(target.replies) ? target.replies : [];
          fresh = {
            id: target.id,
            replyId: pending.reason === 'reply' && replies.length ? replies[replies.length - 1].id : '',
          };
        }
      }
      state.highlightId = fresh ? fresh.id : '';
      state.highlightReplyId = fresh ? fresh.replyId : '';
      applyView({ animate: !soft });
      if (fresh) scheduleHighlightClear();
    } catch (error) {
      if (error?.name === 'AbortError' || seq !== state.requestSeq) return;
      state.loading = false;
      state.abort = null;
      state.pendingHighlight = null;
      if (!state.loaded || !state.messages.length) {
        state.error = error;
        showError(error);
      } else {
        list.setAttribute('aria-busy', 'false');
        showToast(error?.message || '刷新留言失败，请稍后重试。', { tone: 'error' });
      }
    }
  }

  async function handleLike(messageId) {
    if (state.pendingLikes.has(messageId)) return;
    const message = state.messages.find((item) => item.id === messageId);
    if (!message) return;
    const wasLiked = state.liked.has(messageId);
    const nextLiked = !wasLiked;
    const previousLikes = message.likes;
    if (nextLiked) state.liked.add(messageId);
    else state.liked.delete(messageId);
    state.pendingLikes.add(messageId);
    message.likes = Math.max(0, previousLikes + (nextLiked ? 1 : -1));
    updateLikedStorage();
    applyView({ focus: { id: messageId, action: 'like' } });
    try {
      const result = await setLike({ messageId, liker: getVisitorId(), liked: nextLiked });
      const current = state.messages.find((item) => item.id === messageId);
      if (current && Number.isFinite(result?.likedCount)) current.likes = Math.max(0, result.likedCount);
      const confirmedLiked = typeof result?.liked === 'boolean' ? result.liked : nextLiked;
      if (confirmedLiked) state.liked.add(messageId);
      else state.liked.delete(messageId);
      updateLikedStorage();
    } catch (error) {
      const current = state.messages.find((item) => item.id === messageId);
      if (wasLiked) state.liked.add(messageId);
      else state.liked.delete(messageId);
      updateLikedStorage();
      if (current) current.likes = previousLikes;
      showToast(error?.message || (nextLiked ? '点赞失败，请稍后再试。' : '取消点赞失败，请稍后再试。'), {
        tone: 'error',
      });
    } finally {
      state.pendingLikes.delete(messageId);
      if (state.messages.some((item) => item.id === messageId)) {
        applyView({ focus: { id: messageId, action: 'like' } });
      }
    }
  }

  function toggleReplies(messageId) {
    if (state.expanded.has(messageId)) state.expanded.delete(messageId);
    else state.expanded.add(messageId);
    state.highlightReplyId = '';
    applyView({ focus: { id: messageId, action: 'toggle' } });
  }

  function onSearchInput() {
    state.query = searchInput.value;
    if (searchClear) searchClear.hidden = !searchInput.value;
    applyView();
  }

  if (searchClear) {
    searchClear.addEventListener('click', () => {
      setQuery('');
      applyView();
      searchInput.focus({ preventScroll: true });
    });
  }
  searchInput.addEventListener('input', onSearchInput);
  searchInput.addEventListener('search', onSearchInput);
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && searchInput.value) {
      event.preventDefault();
      setQuery('');
      applyView();
    }
  });
  sortButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (button.dataset.sort === state.sort) return;
      setSort(button.dataset.sort);
      applyView({ animate: true });
    });
  });

  list.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-action]');
    if (!trigger || !list.contains(trigger)) return;
    const action = trigger.dataset.action;
    const card = trigger.closest('.msg-card');
    const messageId = card?.dataset.id || trigger.dataset.messageId || '';
    if (!messageId) return;
    if (action === 'like') {
      handleLike(messageId);
    } else if (action === 'reply') {
      const message = state.messages.find((item) => item.id === messageId);
      if (message) openReplySheet(message);
    } else if (action === 'toggle-replies') {
      toggleReplies(messageId);
    }
  });

  statePanel.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-state-action]');
    if (!trigger) return;
    const action = trigger.dataset.stateAction;
    if (action === 'retry') {
      loadMessages();
    } else if (action === 'compose') {
      document.getElementById('openSubmitBtn')?.click();
    } else if (action === 'clear-search') {
      setQuery('');
      applyView();
      searchInput.focus({ preventScroll: true });
    }
  });

  window.addEventListener('nz:messages-changed', (event) => {
    const detail = event.detail || {};
    const reason = detail.reason || '';
    state.pendingHighlight = { id: detail.messageId || '', reason };
    if (reason === 'reply' && detail.messageId) {
      state.expanded.add(detail.messageId);
    }
    if (reason === 'create') {
      if (state.query) setQuery('');
      if (state.sort !== 'newest') setSort('newest');
    }
    loadMessages({ soft: true });
  });

  showLoading();
  loadMessages();
}
