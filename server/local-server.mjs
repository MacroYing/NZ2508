#!/usr/bin/env node
/**
 * NZ2508 本地预览服务器
 * 静态目录：dist/（先运行 npm run build）
 * API：/api/messages、/api/messages.php、/api/messages.node.js、/api/messages.py
 * 数据：data/annual2027.json（项目根目录，便于本地持久化）
 *
 * 用法：node server/local-server.mjs [--api-only] [--port 4173]
 */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA_FILE = process.env.NZ_DATA_FILE || path.join(ROOT, 'data', 'annual2027.json');
const SEED_FILE = path.join(ROOT, 'public', 'data', 'annual2027.json');
const ROLES = ['student', 'teacher', 'guest'];
const MAX_NAME = 24;
const MAX_CONTENT = 1000;
const MAX_REPLY = 500;
const API_PATHS = new Set([
  '/api/messages',
  '/api/messages.php',
  '/api/messages.node.js',
  '/api/messages.py',
]);

const args = process.argv.slice(2);
const apiOnly = args.includes('--api-only');
const portFlag = args.indexOf('--port');
const port = Number(process.env.PORT || (portFlag >= 0 ? args[portFlag + 1] : apiOnly ? 8787 : 4173));
const host = process.env.HOST || (apiOnly ? '127.0.0.1' : '127.0.0.1');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const pad = (value) => String(value).padStart(2, '0');

function nowInfo() {
  const now = new Date();
  const shifted = new Date(now.getTime() + 8 * 60 * 60 * 1000);
  const iso =
    shifted.getUTCFullYear() + '-' + pad(shifted.getUTCMonth() + 1) + '-' + pad(shifted.getUTCDate()) +
    'T' + pad(shifted.getUTCHours()) + ':' + pad(shifted.getUTCMinutes()) + ':' + pad(shifted.getUTCSeconds()) + '+08:00';
  return { iso, ms: Math.floor(now.getTime() / 1000) * 1000 };
}

function initialData() {
  return {
    meta: { title: 'NZ2508 · 2027 新年留言墙', version: 1, year: 2027, updatedAt: nowInfo().iso },
    messages: [],
  };
}

async function ensureDataFile() {
  try {
    await fsp.access(DATA_FILE);
  } catch {
    await fsp.mkdir(path.dirname(DATA_FILE), { recursive: true });
    try {
      await fsp.copyFile(SEED_FILE, DATA_FILE);
    } catch {
      await fsp.writeFile(DATA_FILE, JSON.stringify(initialData(), null, 2) + '\n', 'utf8');
    }
  }
}

async function readData() {
  await ensureDataFile();
  const raw = await fsp.readFile(DATA_FILE, 'utf8');
  return decodeStore(raw);
}

function decodeStore(raw) {
  if (!raw || !raw.trim()) return initialData();
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    throw apiError(500, 'DATA_CORRUPTED', '留言数据文件格式异常，请联系管理员。');
  }
  if (!data || !Array.isArray(data.messages)) {
    throw apiError(500, 'DATA_CORRUPTED', '留言数据文件格式异常，请联系管理员。');
  }
  if (!data.meta || typeof data.meta !== 'object') data.meta = initialData().meta;
  return data;
}

async function writeData(data) {
  data.meta.updatedAt = nowInfo().iso;
  const temp = DATA_FILE + '.tmp';
  await fsp.writeFile(temp, JSON.stringify(data, null, 2) + '\n', 'utf8');
  await fsp.rename(temp, DATA_FILE);
}

function apiError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function textLength(value) {
  return Array.from(value).length;
}

function cleanRole(role) {
  if (typeof role !== 'string' || !ROLES.includes(role)) {
    throw apiError(422, 'INVALID_ROLE', '请选择有效的留言身份。');
  }
  return role;
}

function cleanName(raw) {
  if (typeof raw !== 'string') throw apiError(422, 'INVALID_NAME', '请填写留言者名称。');
  const name = raw.trim().replace(/\s+/gu, ' ');
  if (!name) throw apiError(422, 'INVALID_NAME', '请填写留言者名称。');
  if (textLength(name) > MAX_NAME) {
    throw apiError(422, 'NAME_TOO_LONG', '留言者名称不能超过 ' + MAX_NAME + ' 个字。');
  }
  return name;
}

function cleanContent(raw, max, label) {
  if (typeof raw !== 'string') throw apiError(422, 'INVALID_CONTENT', '请填写' + label + '。');
  const value = raw
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  if (!value) throw apiError(422, 'INVALID_CONTENT', '请填写' + label + '。');
  if (textLength(value) > max) {
    throw apiError(422, 'CONTENT_TOO_LONG', label + '不能超过 ' + max + ' 个字。');
  }
  return value;
}

function findMessage(messages, id) {
  const index = messages.findIndex((message) => message && message.id === id);
  if (index < 0) throw apiError(404, 'MESSAGE_NOT_FOUND', '这条留言不存在，可能已被删除。');
  return index;
}

let mutationQueue = Promise.resolve();
function enqueue(task) {
  const run = mutationQueue.then(task, task);
  mutationQueue = run.then(() => undefined, () => undefined);
  return run;
}

function newId(prefix) {
  const now = new Date(Date.now() + 8 * 60 * 60 * 1000);
  const stamp =
    now.getUTCFullYear() + pad(now.getUTCMonth() + 1) + pad(now.getUTCDate()) +
    pad(now.getUTCHours()) + pad(now.getUTCMinutes()) + pad(now.getUTCSeconds());
  return prefix + '-' + stamp + '-' + crypto.randomBytes(4).toString('hex');
}

async function handleList() {
  const data = await readData();
  return {
    status: 200,
    payload: { ok: true, data: { messages: data.messages, meta: data.meta, count: data.messages.length } },
  };
}

async function handleCreate(body) {
  const now = nowInfo();
  const message = {
    id: newId('m'),
    role: cleanRole(body.role),
    name: cleanName(body.name),
    content: cleanContent(body.content, MAX_CONTENT, '留言内容'),
    createdAt: now.iso,
    createdAtMs: now.ms,
    likes: 0,
    replies: [],
  };
  return enqueue(async () => {
    const data = await readData();
    data.messages.push(message);
    await writeData(data);
    return { status: 201, payload: { ok: true, data: { message } } };
  });
}

async function handleLike(body) {
  const id = typeof body.id === 'string' ? body.id : '';
  if (!id) throw apiError(422, 'INVALID_ID', '缺少留言编号。');
  let liked = true;
  if (Object.prototype.hasOwnProperty.call(body, 'liked')) {
    if (typeof body.liked !== 'boolean') throw apiError(422, 'INVALID_REQUEST', 'liked 必须是布尔值。');
    liked = body.liked;
  }
  return enqueue(async () => {
    const data = await readData();
    const index = findMessage(data.messages, id);
    const rawLikes = Number.isFinite(Number(data.messages[index].likes)) ? Number(data.messages[index].likes) : 0;
    const likes = Math.max(0, rawLikes);
    const nextLikes = liked ? likes + 1 : Math.max(0, likes - 1);
    data.messages[index].likes = nextLikes;
    await writeData(data);
    return { status: 200, payload: { ok: true, data: { id, likes: nextLikes, liked } } };
  });
}

async function handleReply(body) {
  const id = typeof body.id === 'string' ? body.id : '';
  if (!id) throw apiError(422, 'INVALID_ID', '缺少留言编号。');
  const now = nowInfo();
  const reply = {
    id: newId('r'),
    role: cleanRole(body.role),
    name: cleanName(body.name),
    content: cleanContent(body.content, MAX_REPLY, '回复内容'),
    createdAt: now.iso,
    createdAtMs: now.ms,
  };
  return enqueue(async () => {
    const data = await readData();
    const index = findMessage(data.messages, id);
    if (!Array.isArray(data.messages[index].replies)) data.messages[index].replies = [];
    data.messages[index].replies.push(reply);
    await writeData(data);
    return {
      status: 201,
      payload: { ok: true, data: { messageId: id, reply, replyCount: data.messages[index].replies.length } },
    };
  });
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 64 * 1024) throw apiError(413, 'BODY_TOO_LARGE', '请求内容过大。');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw.trim()) throw apiError(400, 'INVALID_JSON', '请求格式不正确。');
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('not an object');
    }
    return parsed;
  } catch {
    throw apiError(400, 'INVALID_JSON', '请求格式不正确。');
  }
}

async function handleApi(req, res) {
  const method = (req.method || 'GET').toUpperCase();
  let result;
  try {
    if (method === 'GET') {
      result = await handleList();
    } else if (method === 'POST') {
      const body = await readJsonBody(req);
      const action = typeof body.action === 'string' ? body.action : '';
      if (action === 'create') result = await handleCreate(body);
      else if (action === 'like') result = await handleLike(body);
      else if (action === 'reply') result = await handleReply(body);
      else throw apiError(422, 'INVALID_ACTION', '未知操作，请刷新页面后重试。');
    } else {
      res.setHeader('Allow', 'GET, POST');
      result = {
        status: 405,
        payload: { ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: '只支持 GET 或 POST 请求。' } },
      };
    }
  } catch (error) {
    const status = Number.isInteger(error && error.status) ? error.status : 500;
    const code = error && error.code ? String(error.code) : 'INTERNAL_ERROR';
    const message =
      status === 500 && !(error && error.status)
        ? '服务器开小差了，请稍后再试。'
        : error && error.message
          ? error.message
          : '未知错误';
    if (!(error && error.status)) console.error('[nz2508] API error:', error);
    result = { status, payload: { ok: false, error: { code, message } } };
  }
  const body = JSON.stringify(result.payload);
  res.writeHead(result.status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

async function handleRawData(req, res) {
  try {
    const data = await readData();
    const payload = { meta: data.meta, messages: data.messages };
    const body = JSON.stringify(payload);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store, max-age=0',
    });
    res.end(body);
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: { code: 'DATA_ERROR', message: '读取数据失败。' } }));
  }
}

async function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST)) {
    res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('尚未构建。请先在项目根目录运行 npm run build，再重启服务器。');
    return;
  }
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }
  if (relative === '/') relative = '/index.html';
  const target = path.resolve(DIST, '.' + relative);
  if (target !== DIST && !target.startsWith(DIST + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  // Never expose server-side source files as static content in local preview.
  if (/\.(php|py|node\.js)$/i.test(target)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  let stat;
  try {
    stat = await fsp.stat(target);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!doctype html><meta charset="utf-8"><title>404</title><p>页面不存在。</p>');
    return;
  }
  if (!stat.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }
  const ext = path.extname(target).toLowerCase();
  const headers = {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
  };
  if (path.basename(target) === 'index.html') headers['Cache-Control'] = 'no-cache';
  res.writeHead(200, headers);
  if ((req.method || 'GET').toUpperCase() === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(target).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    let pathname = url.pathname;
    if (pathname.length > 1) pathname = pathname.replace(/\/+$/, '');
    if (API_PATHS.has(pathname)) {
      if (apiOnly) {
        await handleApi(req, res);
      } else {
        await handleApi(req, res);
      }
      return;
    }
    if (pathname.startsWith('/api/')) {
      res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: false, error: { code: 'NOT_FOUND', message: '接口不存在。' } }));
      return;
    }
    if (pathname === '/data/annual2027.json') {
      await handleRawData(req, res);
      return;
    }
    if (apiOnly) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    await serveStatic(req, res, pathname);
  } catch (error) {
    console.error('[nz2508] request error:', error);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    }
    res.end('Internal Server Error');
  }
});

await ensureDataFile();
server.listen(port, host, () => {
  console.log(`NZ2508 local server: http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
  console.log(`API: /api/messages.php  (also .node.js, .py, /api/messages)`);
  console.log(`Data: ${DATA_FILE}`);
  if (!apiOnly) console.log(`Static: ${DIST}`);
});
