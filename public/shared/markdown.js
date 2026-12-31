/**
 * NZ2508 共享 Markdown 渲染器
 * 规则与留言墙保持一致：GFM + breaks（单换行即换行）。
 * 所有内容先做 HTML 转义再渲染，禁止内联 HTML 与图片，只允许 http(s) / mailto 链接，
 * 外链统一带 target="_blank" rel="noopener noreferrer nofollow"。
 */

const HTML_ESCAPE = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => HTML_ESCAPE[ch]);
}

function isSafeHref(escapedUrl) {
  const raw = String(escapedUrl || '').replace(/&amp;/g, '&').trim();
  return /^https?:\/\//i.test(raw) || /^mailto:/i.test(raw);
}

function applyEmphasis(text) {
  let out = text;
  out = out.replace(/\*\*\*(?=\S)([\s\S]*?\S)\*\*\*/g, '<strong><em>$1</em></strong>');
  out = out.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^\w*])__(?=\S)([\s\S]*?\S)__(?![\w*])/g, '$1<strong>$2</strong>');
  out = out.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
  out = out.replace(/(^|[^*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g, '$1<em>$2</em>');
  out = out.replace(/(^|[^\w_])_(?=[^\s_])([^_\n]*?[^\s_])_(?![\w_])/g, '$1<em>$2</em>');
  return out;
}

export function renderInline(source) {
  let text = escapeHtml(String(source ?? '').replace(/\u0000/g, ''));
  const stash = [];
  const keep = (html) => `\u0000${stash.push(html) - 1}\u0000`;

  // 行内代码
  text = text.replace(/`([^`\n]+)`/g, (match, code) => keep(`<code>${code}</code>`));

  // 图片：与留言墙一致不渲染图片，只保留替代文字
  text = text.replace(/!\[([^\]]*)\]\([^)\s]*(?:\s+&quot;[\s\S]*?&quot;)?\)/g, (match, alt) => alt);

  // 链接 [文字](链接 "标题")
  text = text.replace(
    /\[([^\]]+)\]\(\s*([^\s)]+)(?:\s+&quot;([\s\S]*?)&quot;)?\s*\)/g,
    (match, label, url, title) => {
      if (!isSafeHref(url)) return applyEmphasis(label);
      const href = url.replace(/\s+/g, '');
      const titleAttr = title ? ` title="${title}"` : '';
      return keep(
        `<a href="${href}" target="_blank" rel="noopener noreferrer nofollow"${titleAttr}>${applyEmphasis(label)}</a>`,
      );
    },
  );

  // 尖括号自动链接 <https://…> / <mailto:…>
  text = text.replace(/&lt;((?:https?:\/\/|mailto:)[^<>]*?)&gt;/g, (match, url) => {
    const trimmed = url.trim();
    if (!trimmed || /\s/.test(trimmed) || !isSafeHref(trimmed)) return match;
    return keep(`<a href="${trimmed}" target="_blank" rel="noopener noreferrer nofollow">${trimmed}</a>`);
  });

  // 裸链接 https://…
  text = text.replace(/https?:\/\/[^\s<>"'）】\]]+/g, (match) => {
    let url = match;
    let tail = '';
    const stripped = url.replace(/([.,;:!?，。；：！？、）】》]+)$/u, (trail) => {
      tail = trail;
      return '';
    });
    url = stripped;
    if (!url || !isSafeHref(url)) return match;
    return `${keep(`<a href="${url}" target="_blank" rel="noopener noreferrer nofollow">${url}</a>`)}${tail}`;
  });

  let html = applyEmphasis(text);

  for (let pass = 0; pass < 5 && html.includes('\u0000'); pass += 1) {
    html = html.replace(/\u0000(\d+)\u0000/g, (match, index) => stash[Number(index)] ?? '');
  }

  return html.replace(/\n/g, '<br>\n');
}

const RE_FENCE = /^\s{0,3}(`{3,}|~{3,})\s*([\w+#-]*)\s*$/;
const RE_HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RE_HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const RE_QUOTE = /^\s{0,3}>/;
const RE_UL = /^\s{0,3}[-*+]\s+/;
const RE_OL = /^\s{0,3}\d+[.)]\s+/;
const RE_TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function isBlockStart(line) {
  return (
    RE_FENCE.test(line) ||
    RE_HEADING.test(line) ||
    RE_HR.test(line) ||
    RE_QUOTE.test(line) ||
    RE_UL.test(line) ||
    RE_OL.test(line)
  );
}

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

function parseTable(lines, start) {
  const header = splitTableRow(lines[start]);
  const alignRow = splitTableRow(lines[start + 1]);
  const align = header.map((cell, index) => {
    const spec = alignRow[index] || '';
    if (/^:-+:$/.test(spec)) return 'center';
    if (/^-+:$/.test(spec)) return 'right';
    return '';
  });
  const cellTag = (tag, value, index) =>
    `<${tag}${align[index] ? ` align="${align[index]}"` : ''}>${renderInline(value)}</${tag}>`;

  const rows = [];
  let index = start + 2;
  while (index < lines.length && lines[index].trim() !== '' && lines[index].includes('|')) {
    rows.push(splitTableRow(lines[index]));
    index += 1;
  }

  const headHtml = `<thead><tr>${header.map((cell, i) => cellTag('th', cell, i)).join('')}</tr></thead>`;
  const bodyHtml = rows.length
    ? `<tbody>${rows
        .map((cells) => {
          const padded = header.map((_, i) => (typeof cells[i] === 'string' ? cells[i] : ''));
          return `<tr>${padded.map((cell, i) => cellTag('td', cell, i)).join('')}</tr>`;
        })
        .join('')}</tbody>`
    : '';
  return [`<table>${headHtml}${bodyHtml}</table>`, index];
}

function parseList(lines, start, ordered) {
  const pattern = ordered ? RE_OL : RE_UL;
  const items = [];
  let index = start;
  while (index < lines.length) {
    const line = lines[index];
    if (pattern.test(line)) {
      items.push(line.replace(pattern, ''));
      index += 1;
      continue;
    }
    if (line.trim() === '') break;
    // 列表项的续行（缩进或紧跟的非块级内容）
    if (!isBlockStart(line) && !RE_OL.test(line) && !RE_UL.test(line) && items.length) {
      items[items.length - 1] += `\n${line.trim()}`;
      index += 1;
      continue;
    }
    break;
  }
  const tag = ordered ? 'ol' : 'ul';
  const html = `<${tag}>${items.map((item) => `<li>${renderInline(item)}</li>`).join('')}</${tag}>`;
  return [html, index];
}

export function renderMarkdown(source) {
  const raw = String(source ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '');
  const lines = raw.split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i += 1;
      continue;
    }

    const fence = line.match(RE_FENCE);
    if (fence) {
      const marker = fence[1][0];
      const lang = fence[2] || '';
      const closeRe = new RegExp(`^\\s{0,3}${marker === '`' ? '`' : '~'}{3,}\\s*$`);
      const code = [];
      i += 1;
      while (i < lines.length && !closeRe.test(lines[i])) {
        code.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const cls = lang ? ` class="language-${escapeHtml(lang)}"` : '';
      out.push(`<pre><code${cls}>${escapeHtml(code.join('\n'))}</code></pre>`);
      continue;
    }

    const heading = line.match(RE_HEADING);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${renderInline(heading[2])}</h${level}>`);
      i += 1;
      continue;
    }

    if (RE_HR.test(line)) {
      out.push('<hr>');
      i += 1;
      continue;
    }

    if (RE_QUOTE.test(line)) {
      const quoteLines = [];
      while (i < lines.length && RE_QUOTE.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s{0,3}>\s?/, ''));
        i += 1;
      }
      out.push(`<blockquote>${renderMarkdown(quoteLines.join('\n'))}</blockquote>`);
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && RE_TABLE_SEP.test(lines[i + 1])) {
      const [tableHtml, next] = parseTable(lines, i);
      out.push(tableHtml);
      i = next;
      continue;
    }

    if (RE_UL.test(line)) {
      const [listHtml, next] = parseList(lines, i, false);
      out.push(listHtml);
      i = next;
      continue;
    }

    if (RE_OL.test(line)) {
      const [listHtml, next] = parseList(lines, i, true);
      out.push(listHtml);
      i = next;
      continue;
    }

    const paragraph = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !isBlockStart(lines[i]) &&
      !(lines[i].includes('|') && i + 1 < lines.length && RE_TABLE_SEP.test(lines[i + 1]))
    ) {
      paragraph.push(lines[i]);
      i += 1;
    }
    out.push(`<p>${renderInline(paragraph.join('\n'))}</p>`);
  }

  return out.join('\n');
}
