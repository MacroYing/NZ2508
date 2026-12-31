/**
 * NZ2508 · 悄悄话分享图片
 * 把悄悄话接收者链接画成一张明信片风格的宣传图：左侧文案卡片 + 右下角小二维码。
 * 二维码由 /private/qr-code.js 离线生成，不请求任何第三方服务。
 */

import { encodeQr } from '/private/qr-code.js';

const FONT = '"Sarasa Gothic SC", "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const MONO = '"Cascadia Code", "SFMono-Regular", Consolas, "Liberation Mono", monospace';

const WIDTH = 720;
const HEIGHT = 1160;
const PIXEL_RATIO = 2;

const COLORS = {
  bg: '#f4eee4',
  card: '#fcf8f1',
  plate: '#ffffff',
  qrDark: '#11161f',
  ink: '#1b2531',
  ink2: '#47515d',
  muted: '#746f67',
  accent: '#b63d30',
  accentSoft: 'rgba(182, 61, 48, 0.10)',
  gold: '#a37b3b',
  onAccent: '#fff8f1',
  line: 'rgba(35, 43, 55, 0.12)',
  lineStrong: 'rgba(35, 43, 55, 0.20)',
};

const FONT_SAMPLE = '有人给你留了一条悄悄话扫一扫二维码打开只属于你的新年留言墙雪落窗外灯火可亲链接仅持有者可见请勿转发致微信手机相机';

function roundRectPath(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}

async function ensureFonts() {
  if (!document.fonts || typeof document.fonts.load !== 'function') return;
  try {
    await document.fonts.load(`700 40px "Sarasa Gothic SC"`, FONT_SAMPLE);
    await document.fonts.load(`800 40px "Sarasa Gothic SC"`, FONT_SAMPLE);
    await document.fonts.ready;
  } catch (error) {
    /* 字体没加载好就退回系统字体，不影响生成图片 */
  }
}

/** 右上角的「悄悄话」小标签 */
function drawPill(ctx, text, rightX, baselineY) {
  ctx.font = `700 17px ${FONT}`;
  const textWidth = ctx.measureText(text).width;
  const width = textWidth + 40;
  const height = 36;
  const x = rightX - width;
  const y = baselineY - height + 13;
  ctx.font = `700 17px ${FONT}`;
  roundRectPath(ctx, x, y, width, height, height / 2);
  ctx.fillStyle = COLORS.accentSoft;
  ctx.fill();
  ctx.fillStyle = COLORS.accent;
  ctx.fillText(text, x + 20, baselineY);
}

/** 四角星装饰 */
function drawSparkle(ctx, cx, cy, size, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  const inner = size * 0.28;
  for (let i = 0; i < 4; i++) {
    const angle = (Math.PI / 2) * i;
    const nextAngle = angle + Math.PI / 4;
    const x1 = Math.cos(angle) * size;
    const y1 = Math.sin(angle) * size;
    const x2 = Math.cos(nextAngle) * inner;
    const y2 = Math.sin(nextAngle) * inner;
    if (i === 0) ctx.moveTo(x1, y1);
    else ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** 收件人胶囊标签 */
function drawRecipientPill(ctx, recipientName, x, y) {
  const maxWidth = 444;
  let label = `致 ${recipientName}`;
  let fontSize = 24;

  ctx.font = `700 ${fontSize}px ${FONT}`;
  while (fontSize > 16 && ctx.measureText(label).width > maxWidth) {
    fontSize -= 2;
    ctx.font = `700 ${fontSize}px ${FONT}`;
  }
  if (ctx.measureText(label).width > maxWidth) {
    let chars = Array.from(label);
    while (chars.length > 1 && ctx.measureText(`${chars.join('')}…`).width > maxWidth) {
      chars = chars.slice(0, -1);
    }
    label = `${chars.join('')}…`;
  }

  const textWidth = ctx.measureText(label).width;
  const height = 52;
  const width = Math.round(textWidth) + 48;
  roundRectPath(ctx, x, y, width, height, height / 2);
  ctx.fillStyle = COLORS.accent;
  ctx.fill();
  ctx.fillStyle = COLORS.onAccent;
  ctx.font = `700 ${fontSize}px ${FONT}`;
  ctx.fillText(label, x + 24, y + height / 2 + fontSize * 0.36);
}

/** 右下角的小二维码：模块取整数像素，白底卡片自带留白 */
function drawQr(ctx, qr, plateX, plateY, plateSize) {
  const count = qr.size;
  const padding = 19;
  const boxSize = plateSize - padding * 2;
  const cell = Math.max(1, Math.floor(boxSize / (count + 8)));
  const total = cell * (count + 8);
  const originX = plateX + Math.round((plateSize - total) / 2) + cell * 4;
  const originY = plateY + Math.round((plateSize - total) / 2) + cell * 4;

  ctx.fillStyle = COLORS.qrDark;
  for (let row = 0; row < count; row++) {
    const line = qr.modules[row];
    for (let col = 0; col < count; col++) {
      if (line[col]) {
        ctx.fillRect(originX + col * cell, originY + row * cell, cell, cell);
      }
    }
  }
}

/**
 * 绘制悄悄话分享图片。
 * @param {{ recipientName?: string, url: string }} options
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function createNoteShareCanvas({ recipientName, url }) {
  if (!url) throw new Error('缺少悄悄话链接，无法生成图片。');
  const qr = encodeQr(url);
  await ensureFonts();

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * PIXEL_RATIO;
  canvas.height = HEIGHT * PIXEL_RATIO;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器不支持生成图片。');

  ctx.scale(PIXEL_RATIO, PIXEL_RATIO);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  /* ---------- 背景 ---------- */
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const glowRight = ctx.createRadialGradient(WIDTH - 10, 30, 20, WIDTH - 10, 30, 560);
  glowRight.addColorStop(0, 'rgba(196, 74, 54, 0.16)');
  glowRight.addColorStop(1, 'rgba(196, 74, 54, 0)');
  ctx.fillStyle = glowRight;
  ctx.fillRect(0, 0, WIDTH, 640);

  const glowLeft = ctx.createRadialGradient(0, 120, 10, 0, 120, 440);
  glowLeft.addColorStop(0, 'rgba(186, 141, 76, 0.16)');
  glowLeft.addColorStop(1, 'rgba(186, 141, 76, 0)');
  ctx.fillStyle = glowLeft;
  ctx.fillRect(0, 0, WIDTH, 620);

  /* ---------- 明信片卡片 ---------- */
  const card = { x: 44, y: 44, w: WIDTH - 88, h: HEIGHT - 88, r: 40 };
  ctx.save();
  ctx.shadowColor = 'rgba(60, 42, 22, 0.20)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = COLORS.card;
  roundRectPath(ctx, card.x, card.y, card.w, card.h, card.r);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 2;
  roundRectPath(ctx, card.x + 1, card.y + 1, card.w - 2, card.h - 2, card.r - 1);
  ctx.stroke();

  const left = card.x + 44; // 88
  const right = card.x + card.w - 44; // 632

  // 卡片内的柔和光晕
  const cardGlow = ctx.createRadialGradient(548, 300, 10, 548, 300, 230);
  cardGlow.addColorStop(0, 'rgba(182, 61, 48, 0.10)');
  cardGlow.addColorStop(1, 'rgba(182, 61, 48, 0)');
  ctx.fillStyle = cardGlow;
  ctx.fillRect(card.x + card.r, card.y, card.w - card.r * 2, 540);

  /* ---------- 页头 ---------- */
  ctx.fillStyle = COLORS.ink;
  ctx.font = `700 24px ${FONT}`;
  ctx.fillText('NZ2508', left, 116);
  const brandWidth = ctx.measureText('NZ2508').width;
  ctx.fillStyle = COLORS.muted;
  ctx.font = `600 17px ${FONT}`;
  ctx.fillText('· 2027 新年留言墙', left + brandWidth + 10, 116);

  ctx.textAlign = 'right';
  drawPill(ctx, '悄悄话', right, 116);
  ctx.textAlign = 'left';

  // 星点装饰
  drawSparkle(ctx, 586, 214, 14, 'rgba(182, 61, 48, 0.28)');
  drawSparkle(ctx, 556, 250, 8, 'rgba(163, 123, 59, 0.45)');
  drawSparkle(ctx, 616, 262, 6, 'rgba(163, 123, 59, 0.35)');

  /* ---------- 主标题区 ---------- */
  ctx.fillStyle = COLORS.ink2;
  ctx.font = `600 26px ${FONT}`;
  ctx.fillText('有人给你留了一条', left, 246);

  ctx.fillStyle = COLORS.accent;
  ctx.font = `800 108px ${FONT}`;
  ctx.fillText('悄悄话', left - 4, 372);

  const name = String(recipientName || '').trim().replace(/\s+/g, ' ') || '你';
  drawRecipientPill(ctx, name, left, 408);

  ctx.fillStyle = COLORS.ink2;
  ctx.font = `600 24px ${FONT}`;
  ctx.fillText('一份只属于你的悄悄话，扫码就能打开。', left, 540);

  ctx.fillStyle = COLORS.muted;
  ctx.font = `400 19px ${FONT}`;
  ctx.fillText('留言墙里还有同学们的 2027 新年祝福，等你来写。', left, 582);

  /* ---------- 虚线分隔 ---------- */
  ctx.save();
  ctx.strokeStyle = COLORS.lineStrong;
  ctx.lineWidth = 2;
  ctx.setLineDash([2, 9]);
  ctx.beginPath();
  ctx.moveTo(left, 632);
  ctx.lineTo(right, 632);
  ctx.stroke();
  ctx.restore();

  /* ---------- 底部：左侧品牌文案 + 右下角二维码 ---------- */
  const plateSize = 264;
  const plateX = right - plateSize; // 368
  const plateY = 780;

  ctx.fillStyle = COLORS.ink;
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText('NZ2508', left, 872);

  ctx.fillStyle = COLORS.ink2;
  ctx.font = `600 22px ${FONT}`;
  ctx.fillText('2027 新年留言墙', left, 906);

  roundRectPath(ctx, left, 924, 42, 6, 3);
  ctx.fillStyle = COLORS.accent;
  ctx.fill();

  ctx.fillStyle = COLORS.muted;
  ctx.font = `400 18px ${FONT}`;
  ctx.fillText('雪落窗外，灯火可亲', left, 964);

  ctx.fillStyle = COLORS.muted;
  ctx.font = `400 13px ${MONO}`;
  ctx.fillText('nz2508.macroying.cn', left, 996);

  ctx.fillStyle = COLORS.muted;
  ctx.font = `400 14px ${FONT}`;
  ctx.fillText('链接仅持有人可见，请勿转发。', left, 1044);

  // 二维码上方的提示
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.accent;
  ctx.font = `700 17px ${FONT}`;
  ctx.fillText('扫码打开悄悄话', right, 760);
  ctx.textAlign = 'left';

  // 二维码白底卡片
  ctx.save();
  ctx.shadowColor = 'rgba(60, 42, 22, 0.16)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = COLORS.plate;
  roundRectPath(ctx, plateX, plateY, plateSize, plateSize, 30);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = COLORS.line;
  ctx.lineWidth = 2;
  roundRectPath(ctx, plateX + 1, plateY + 1, plateSize - 2, plateSize - 2, 29);
  ctx.stroke();

  drawQr(ctx, qr, plateX, plateY, plateSize);

  return canvas;
}

/**
 * 生成 PNG 图片 Blob。
 * @param {{ recipientName?: string, url: string }} options
 * @returns {Promise<Blob>}
 */
export async function createNoteShareBlob(options) {
  const canvas = await createNoteShareCanvas(options);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('生成图片失败了，请稍后再试。');
  return blob;
}
