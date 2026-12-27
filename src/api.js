import { markdownToPlainText, renderMarkdown } from './markdown.js';

const API_FILES = {
  php: ['messages.php'],
  node: ['messages.node.js', 'messages.js'],
  python: ['messages.py'],
};

const requested = new URLSearchParams(window.location.search).get('api');
let preferred = requested && API_FILES[requested] ? requested : 'php';

export class ApiError extends Error {
  constructor(message, { status = 0, code = '' } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function getApiBackend() {
  return preferred;
}

function basePath() {
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${base.endsWith('/') ? '' : '/'}api/`;
}

function candidateUrls(file, params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  }
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return API_FILES[file].map((name) => `${basePath()}${name}${suffix}`);
}

async function parse(response) {
  let text = '';
  let data = null;
  try {
    text = await response.text();
  } catch {
    text = '';
  }
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!response.ok) {
    const apiError = data && typeof data.error === 'object' ? data.error : null;
    const message =
      (apiError && apiError.message) ||
      (typeof data?.error === 'string' ? data.error : '') ||
      data?.message ||
      (response.status === 404
        ? '留言服务暂时不可用，请稍后再试。'
        : response.status === 429
          ? '操作太快啦，请稍后再试。'
          : '服务暂时不可用，请稍后再试。');
    throw new ApiError(message, { status: response.status, code: apiError?.code || data?.code || '' });
  }
  if (!data || typeof data !== 'object') {
    throw new ApiError('服务返回了无法识别的内容。', { status: response.status });
  }
  if (data.ok === false) {
    throw new ApiError(data.error || data.message || '操作没有成功，请稍后再试。', {
      status: response.status,
      code: data.code || '',
    });
  }
  return data;
}

async function request(file, init = {}, params = {}) {
  const urls = candidateUrls(file, params);
  let lastError = null;
  let lastNotFound = false;
  for (let index = 0; index < urls.length; index += 1) {
    try {
      const response = await fetch(urls[index], init);
      if (response.status === 404 && index < urls.length - 1) {
        lastNotFound = true;
        continue;
      }
      return await parse(response);
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      if (error instanceof ApiError) {
        lastError = error;
        if (error.status === 404 && index < urls.length - 1) {
          lastNotFound = true;
          continue;
        }
        throw error;
      }
      lastError = new ApiError('网络好像开小差了，请检查网络后再试。');
      lastNotFound = false;
    }
  }
  if (lastError) throw lastError;
  throw new ApiError(lastNotFound ? '留言服务暂时不可用，请稍后再试。' : '连接留言服务失败，请稍后再试。');
}

function unwrap(data) {
  if (data && typeof data === 'object' && data.data && typeof data.data === 'object') return data.data;
  return data && typeof data === 'object' ? data : {};
}

function normalizeMessage(message) {
  if (!message || typeof message !== 'object') return null;
  const rawLikes = Array.isArray(message.likes) ? message.likes.length : Number(message.likes);
  return {
    id: String(message.id || ''),
    role: ['student', 'teacher', 'guest'].includes(message.role) ? message.role : 'guest',
    name: String(message.name || ''),
    content: String(message.content || ''),
    createdAt: String(message.createdAt || ''),
    likes: Number.isFinite(rawLikes) && rawLikes > 0 ? Math.floor(rawLikes) : 0,
    replies: Array.isArray(message.replies)
      ? message.replies
          .map((reply) => ({
            id: String(reply?.id || ''),
            role: ['student', 'teacher', 'guest'].includes(reply?.role) ? reply.role : 'guest',
            name: String(reply?.name || ''),
            content: String(reply?.content || ''),
            createdAt: String(reply?.createdAt || ''),
          }))
          .filter((reply) => reply.id && reply.name && reply.content)
      : [],
  };
}

export async function fetchMessages({ signal } = {}) {
  const data = await request(
    preferred,
    {
      method: 'GET',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      signal,
    },
    { t: Date.now() },
  );
  const payload = unwrap(data);
  const list = Array.isArray(payload.messages) ? payload.messages : [];
  return list.map(normalizeMessage).filter((message) => message && message.id);
}

export async function createMessage({ role, name, content, signal } = {}) {
  const data = unwrap(
    await request(preferred, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ action: 'create', role, name, content }),
      signal,
    }),
  );
  return {
    message: normalizeMessage(data.message),
    count: Number.isFinite(Number(data.count)) ? Number(data.count) : undefined,
  };
}

export async function createReply({ messageId, role, name, content, signal } = {}) {
  const data = unwrap(
    await request(preferred, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ action: 'reply', id: messageId, messageId, role, name, content }),
      signal,
    }),
  );
  return { messageId, reply: data.reply || null, replyCount: data.replyCount };
}

export async function setLike({ messageId, liker, liked = true, signal } = {}) {
  const wantLiked = liked !== false;
  const data = unwrap(
    await request(preferred, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ action: 'like', id: messageId, messageId, liker, liked: wantLiked }),
      signal,
    }),
  ) || {};
  return {
    messageId,
    liked: typeof data.liked === 'boolean' ? data.liked : wantLiked,
    likedCount: Number.isFinite(Number(data.likes)) ? Number(data.likes) : undefined,
  };
}

export function bindEmojiToMarkdown(root) {
  // Small helper for callers that render server content themselves.
  if (!root) return root;
  root.innerHTML = renderMarkdown(String(root.dataset.raw || ''));
  return root;
}

export { markdownToPlainText, renderMarkdown };
