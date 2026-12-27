/**
 * NZ2508 · 2027 新年留言墙 — Node.js 云函数（热铁盒网页托管）
 * 访问：/api/messages.node.js  （.node.js 后缀必须出现在 URL 中）
 * GET 读取；POST 创建 / 点赞 / 回复。数据：data/annual2027.json
 * 仅使用内置 fs 与 crypto，无第三方 npm 依赖。
 */
const fs = require('fs');
const crypto = require('crypto');

const DATA_FILE = 'data/annual2027.json';
const ROLES = ['student', 'teacher', 'guest'];
const MAX_NAME = 24;
const MAX_CONTENT = 1000;
const MAX_REPLY = 500;

function nzError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function nzInitialData() {
  const now = new Date();
  return {
    meta: { title: 'NZ2508 · 2027 新年留言墙', version: 1, year: 2027, updatedAt: nzIso(now) },
    messages: [],
  };
}

function nzIso(date) {
  const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const pad = (value) => String(value).padStart(2, '0');
  return (
    shifted.getUTCFullYear() + '-' + pad(shifted.getUTCMonth() + 1) + '-' + pad(shifted.getUTCDate()) +
    'T' + pad(shifted.getUTCHours()) + ':' + pad(shifted.getUTCMinutes()) + ':' + pad(shifted.getUTCSeconds()) +
    '+08:00'
  );
}

function nzNow() {
  const now = new Date();
  const seconds = Math.floor(now.getTime() / 1000);
  return { iso: nzIso(now), ms: seconds * 1000 };
}

function nzDecode(raw) {
  if (!raw || !String(raw).trim()) return nzInitialData();
  let data;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw nzError(500, 'DATA_CORRUPTED', '留言数据文件格式异常，请联系管理员。');
  }
  if (!data || !Array.isArray(data.messages)) {
    throw nzError(500, 'DATA_CORRUPTED', '留言数据文件格式异常，请联系管理员。');
  }
  if (!data.meta || typeof data.meta !== 'object') data.meta = nzInitialData().meta;
  return data;
}

function nzRead() {
  if (!fs.existsSync(DATA_FILE)) return nzInitialData();
  try {
    return nzDecode(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (error) {
    if (error.status) throw error;
    throw nzError(500, 'DATA_READ_FAILED', '读取留言数据失败，请稍后再试。');
  }
}

function nzWrite(data) {
  try {
    data.meta.updatedAt = nzIso(new Date());
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2) + '\n', 'utf8');
  } catch (error) {
    throw nzError(500, 'DATA_WRITE_FAILED', '写入留言数据失败，请稍后再试。');
  }
}

function nzTextLength(value) {
  return Array.from(value).length;
}

function nzRole(role) {
  if (typeof role !== 'string' || !ROLES.includes(role)) {
    throw nzError(422, 'INVALID_ROLE', '请选择有效的留言身份。');
  }
  return role;
}

function nzName(raw) {
  if (typeof raw !== 'string') throw nzError(422, 'INVALID_NAME', '请填写留言者名称。');
  const name = raw.trim().replace(/\s+/gu, ' ');
  if (!name) throw nzError(422, 'INVALID_NAME', '请填写留言者名称。');
  if (nzTextLength(name) > MAX_NAME) {
    throw nzError(422, 'NAME_TOO_LONG', '留言者名称不能超过 ' + MAX_NAME + ' 个字。');
  }
  return name;
}

function nzContent(raw, max, label) {
  if (typeof raw !== 'string') throw nzError(422, 'INVALID_CONTENT', '请填写' + label + '。');
  const value = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (!value) throw nzError(422, 'INVALID_CONTENT', '请填写' + label + '。');
  if (nzTextLength(value) > max) {
    throw nzError(422, 'CONTENT_TOO_LONG', label + '不能超过 ' + max + ' 个字。');
  }
  return value;
}

function nzFind(messages, id) {
  const index = messages.findIndex((message) => message && message.id === id);
  if (index < 0) throw nzError(404, 'MESSAGE_NOT_FOUND', '这条留言不存在，可能已被删除。');
  return index;
}

function nzBody() {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (error) {
      throw nzError(400, 'INVALID_JSON', '请求格式不正确。');
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw nzError(400, 'INVALID_JSON', '请求格式不正确。');
  }
  return body;
}

function nzRoute() {
  const method = (req.method || 'GET').toUpperCase();
  if (method === 'GET') {
    const data = nzRead();
    return {
      status: 200,
      payload: { ok: true, data: { messages: data.messages, meta: data.meta, count: data.messages.length } },
    };
  }
  if (method !== 'POST') {
    return { status: 405, payload: { ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: '只支持 GET 或 POST 请求。' } } };
  }

  const body = nzBody();
  const action = typeof body.action === 'string' ? body.action : '';
  const now = nzNow();

  if (action === 'create') {
    const message = {
      id: 'm-' + now.iso.replace(/[-:T+]/g, '').slice(0, 14) + '-' + crypto.randomBytes(4).toString('hex'),
      role: nzRole(body.role),
      name: nzName(body.name),
      content: nzContent(body.content, MAX_CONTENT, '留言内容'),
      createdAt: now.iso,
      createdAtMs: now.ms,
      likes: 0,
      replies: [],
    };
    const data = nzRead();
    data.messages.push(message);
    nzWrite(data);
    return { status: 201, payload: { ok: true, data: { message } } };
  }

  if (action === 'like') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!id) throw nzError(422, 'INVALID_ID', '缺少留言编号。');
    let liked = true;
    if (Object.prototype.hasOwnProperty.call(body, 'liked')) {
      if (typeof body.liked !== 'boolean') throw nzError(422, 'INVALID_REQUEST', 'liked 必须是布尔值。');
      liked = body.liked;
    }
    const data = nzRead();
    const index = nzFind(data.messages, id);
    const rawLikes = Number.isFinite(Number(data.messages[index].likes)) ? Number(data.messages[index].likes) : 0;
    const likes = Math.max(0, rawLikes);
    const nextLikes = liked ? likes + 1 : Math.max(0, likes - 1);
    data.messages[index].likes = nextLikes;
    nzWrite(data);
    return { status: 200, payload: { ok: true, data: { id, likes: nextLikes, liked } } };
  }

  if (action === 'reply') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!id) throw nzError(422, 'INVALID_ID', '缺少留言编号。');
    const reply = {
      id: 'r-' + now.iso.replace(/[-:T+]/g, '').slice(0, 14) + '-' + crypto.randomBytes(4).toString('hex'),
      role: nzRole(body.role),
      name: nzName(body.name),
      content: nzContent(body.content, MAX_REPLY, '回复内容'),
      createdAt: now.iso,
      createdAtMs: now.ms,
    };
    const data = nzRead();
    const index = nzFind(data.messages, id);
    if (!Array.isArray(data.messages[index].replies)) data.messages[index].replies = [];
    data.messages[index].replies.push(reply);
    nzWrite(data);
    return {
      status: 201,
      payload: {
        ok: true,
        data: { messageId: id, reply, replyCount: data.messages[index].replies.length },
      },
    };
  }

  throw nzError(422, 'INVALID_ACTION', '未知操作，请刷新页面后重试。');
}

let nzResult;
try {
  nzResult = nzRoute();
} catch (error) {
  const status = Number.isInteger(error && error.status) ? error.status : 500;
  const code = error && error.code ? String(error.code) : 'INTERNAL_ERROR';
  const message = status === 500 && !(error && error.status) ? '服务器开小差了，请稍后再试。' : error.message;
  nzResult = { status, payload: { ok: false, error: { code, message } } };
}
if (typeof res.setHeader === 'function') {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}
if (typeof res.status === 'function') res.status(nzResult.status);
else res.statusCode = nzResult.status;
res.json(nzResult.payload);
