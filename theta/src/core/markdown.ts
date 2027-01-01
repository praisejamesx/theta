import type { BlockType } from './types';

export interface ParsedBlock {
  type: BlockType;
  text: string;
}

/* ------------------------------------------------------------------ */
/* Media payload helpers (stored in block.text)                        */
/* ------------------------------------------------------------------ */

export interface ImageData {
  src: string;
  alt: string;
  caption: string;
}

export function serializeImage(img: Partial<ImageData>): string {
  return JSON.stringify({
    src: img.src ?? '',
    alt: img.alt ?? '',
    caption: img.caption ?? '',
  });
}

export function parseImage(text: string): ImageData {
  const raw = (text ?? '').trim();
  if (raw.startsWith('{')) {
    try {
      const j = JSON.parse(raw);
      return {
        src: typeof j?.src === 'string' ? j.src : '',
        alt: typeof j?.alt === 'string' ? j.alt : '',
        caption: typeof j?.caption === 'string' ? j.caption : '',
      };
    } catch {
      /* fall through */
    }
  }
  const md = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+["']([^"']*)["'])?\)$/.exec(raw);
  if (md) return { src: md[2], alt: md[1] || '', caption: md[3] || '' };
  return { src: raw, alt: '', caption: '' };
}

export function serializeEmbed(url: string, title?: string): string {
  const u = url.trim();
  return title ? JSON.stringify({ url: u, title }) : u;
}

export function parseEmbed(text: string): { url: string; title?: string } {
  const raw = (text ?? '').trim();
  if (raw.startsWith('{')) {
    try {
      const j = JSON.parse(raw);
      if (typeof j?.url === 'string') {
        return {
          url: j.url.trim(),
          title: typeof j?.title === 'string' && j.title ? j.title : undefined,
        };
      }
    } catch {
      /* fall through */
    }
  }
  return { url: raw };
}

export function isBareUrl(raw: string): boolean {
  return /^https?:\/\/\S+$/i.test(raw.trim());
}

export function isImageUrl(raw: string): boolean {
  if (!isBareUrl(raw)) return false;
  try {
    const u = new URL(raw.trim());
    return (
      /\.(png|jpe?g|gif|webp|svg|avif|bmp)(\?|#|$)/i.test(u.pathname) ||
      /(images\.unsplash\.com|cloudinary\.com|imgur\.com)/i.test(u.hostname)
    );
  } catch {
    return false;
  }
}

export function isTweetUrl(raw: string): boolean {
  if (!isBareUrl(raw)) return false;
  try {
    const u = new URL(raw.trim());
    return /^(www\.|mobile\.)?(twitter|x)\.com$/i.test(u.hostname) && /\/status\/\d+/.test(u.pathname);
  } catch {
    return false;
  }
}

export function isYouTubeUrl(raw: string): boolean {
  if (!isBareUrl(raw)) return false;
  try {
    const u = new URL(raw.trim());
    return /(^|\.)(youtube\.com|youtu\.be)$/i.test(u.hostname);
  } catch {
    return false;
  }
}

export function isEmbedUrl(raw: string): boolean {
  return isTweetUrl(raw) || isYouTubeUrl(raw);
}

/* ------------------------------------------------------------------ */
/* Markdown → blocks                                                   */
/* ------------------------------------------------------------------ */

function normalizeChartCode(content: string, subtype?: string): string {
  const raw = content.trim();
  if (raw.startsWith('{')) {
    try {
      const j = JSON.parse(raw);
      if (j && typeof j === 'object' && !j.type && subtype) {
        j.type = subtype;
        return JSON.stringify(j, null, 2);
      }
      return raw;
    } catch {
      return raw;
    }
  }
  if (subtype) {
    if (/^#\s*type\s*:/im.test(raw)) return raw;
    return `# type: ${subtype}\n${raw}`;
  }
  return raw;
}

function parseFence(info: string, content: string): ParsedBlock {
  const lower = info.toLowerCase().trim();
  const [head] = lower.split(/[:\s]/);
  const subtype = lower.includes(':') ? lower.split(':')[1]?.trim() : undefined;

  if (['math', 'latex', 'tex', 'katex'].includes(head)) {
    return { type: 'math', text: content.trim() };
  }
  if (['chart', 'plot', 'graph', 'chartjs', 'finance', 'financial', 'candlestick', 'candles', 'ohlc', 'pie'].includes(head)) {
    let st = subtype;
    if (!st) {
      if (['finance', 'financial', 'candlestick', 'candles', 'ohlc'].includes(head)) st = 'candlestick';
      else if (head === 'pie') st = 'pie';
    }
    if (st === 'candles' || st === 'ohlc' || st === 'finance') st = 'candlestick';
    return { type: 'chart', text: normalizeChartCode(content, st) };
  }
  if (['image', 'img', 'picture', 'photo'].includes(head)) {
    const raw = content.trim();
    if (raw.startsWith('{')) return { type: 'image', text: raw };
    const lines = raw.split('\n');
    const src = lines[0]?.trim() ?? '';
    const caption = lines.slice(1).join(' ').trim();
    return { type: 'image', text: serializeImage({ src, caption }) };
  }
  if (['embed', 'tweet', 'twitter', 'x', 'youtube', 'video', 'bookmark', 'link'].includes(head)) {
    const raw = content.trim();
    if (raw.startsWith('{')) return { type: 'embed', text: raw };
    return { type: 'embed', text: serializeEmbed(raw.split('\n')[0]?.trim() ?? '') };
  }
  if (head === 'table') return { type: 'table', text: content.trim() };
  return { type: 'code', text: content };
}

const RE_HEADING = /^(#{1,6})\s+(.*)$/;
const RE_DIVIDER = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
const RE_QUOTE = /^\s*>\s?(.*)$/;
const RE_BULLET = /^\s*[-*+]\s+(.*)$/;
const RE_NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const RE_IMAGE = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+["']([^"']*)["'])?\)\s*$/;
const RE_TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/;

function isTableStart(lines: string[], i: number): boolean {
  const cur = lines[i] ?? '';
  const next = lines[i + 1] ?? '';
  return cur.includes('|') && RE_TABLE_SEP.test(next) && !RE_TABLE_SEP.test(cur);
}

function isBlockStart(lines: string[], i: number): boolean {
  const raw = lines[i] ?? '';
  const t = raw.trim();
  if (!t) return true;
  if (/^(```+|~~~+)/.test(t)) return true;
  if (t.startsWith('$$') || t.startsWith('\\[')) return true;
  if (RE_HEADING.test(t)) return true;
  if (RE_DIVIDER.test(raw)) return true;
  if (RE_QUOTE.test(raw)) return true;
  if (RE_BULLET.test(raw) || RE_NUMBERED.test(raw)) return true;
  if (RE_IMAGE.test(t)) return true;
  if (isTableStart(lines, i)) return true;
  if (isBareUrl(t) && (isEmbedUrl(t) || isImageUrl(t))) return true;
  return false;
}

export function parseMarkdown(md: string): ParsedBlock[] {
  const src = (md ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = src.split('\n');
  const out: ParsedBlock[] = [];
  const push = (type: BlockType, text: string) => {
    out.push({ type, text });
  };

  let i = 0;
  while (i < lines.length) {
    const raw = lines[i];
    const t = raw.trim();
    if (!t) {
      i++;
      continue;
    }

    // fenced code / math / chart / image / embed
    const fence = /^\s*(```+|~~~+)\s*(.*)$/.exec(raw);
    if (fence) {
      const marker = fence[1][0];
      const info = fence[2].trim();
      const body: string[] = [];
      i++;
      const closeRe = new RegExp(`^\\s*${marker === '`' ? '```+' : '~~~+'}\\s*$`);
      while (i < lines.length && !closeRe.test(lines[i])) {
        body.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      // drop a single trailing blank line inside fences
      if (body.length && body[body.length - 1].trim() === '') body.pop();
      const parsed = parseFence(info, body.join('\n'));
      push(parsed.type, parsed.text);
      continue;
    }

    // display math $$ … $$ or \[ … \]
    if (t.startsWith('$$')) {
      const rest = t.slice(2);
      if (rest.includes('$$')) {
        push('math', rest.slice(0, rest.indexOf('$$')).trim());
        i++;
        continue;
      }
      const buf: string[] = [];
      if (rest.trim()) buf.push(rest.trim());
      i++;
      while (i < lines.length) {
        const l = lines[i];
        const lt = l.trim();
        if (lt === '$$') {
          i++;
          break;
        }
        if (lt.endsWith('$$')) {
          buf.push(lt.slice(0, -2));
          i++;
          break;
        }
        buf.push(l);
        i++;
      }
      push('math', buf.join('\n').trim());
      continue;
    }
    if (t.startsWith('\\[')) {
      const rest = t.slice(2);
      const buf: string[] = [];
      if (rest.includes('\\]')) {
        push('math', rest.slice(0, rest.indexOf('\\]')).trim());
        i++;
        continue;
      }
      if (rest.trim()) buf.push(rest.trim());
      i++;
      while (i < lines.length) {
        const l = lines[i];
        if (l.includes('\\]')) {
          buf.push(l.slice(0, l.indexOf('\\]')));
          i++;
          break;
        }
        buf.push(l);
        i++;
      }
      push('math', buf.join('\n').trim());
      continue;
    }

    // heading
    const h = RE_HEADING.exec(t);
    if (h) {
      const level = Math.min(3, h[1].length);
      push(level === 1 ? 'h1' : level === 2 ? 'h2' : 'h3', h[2].trim());
      i++;
      continue;
    }

    // divider
    if (RE_DIVIDER.test(raw)) {
      push('divider', '');
      i++;
      continue;
    }

    // table
    if (isTableStart(lines, i)) {
      const tbl: string[] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        tbl.push(lines[i].trimEnd());
        i++;
      }
      push('table', tbl.join('\n'));
      continue;
    }

    // blockquote
    const q = RE_QUOTE.exec(raw);
    if (q) {
      const buf: string[] = [q[1]];
      i++;
      while (i < lines.length) {
        const m = RE_QUOTE.exec(lines[i]);
        if (!m) break;
        buf.push(m[1]);
        i++;
      }
      push('quote', buf.join('\n').trim());
      continue;
    }

    // lists
    const b = RE_BULLET.exec(raw);
    if (b) {
      push('bullet', b[1].trim());
      i++;
      continue;
    }
    const n = RE_NUMBERED.exec(raw);
    if (n) {
      push('numbered', n[1].trim());
      i++;
      continue;
    }

    // standalone image
    const img = RE_IMAGE.exec(t);
    if (img) {
      push('image', serializeImage({ src: img[2], alt: img[1] || '', caption: img[3] || '' }));
      i++;
      continue;
    }

    // standalone embed / image url
    if (isBareUrl(t)) {
      if (isEmbedUrl(t)) {
        push('embed', serializeEmbed(t));
        i++;
        continue;
      }
      if (isImageUrl(t)) {
        push('image', serializeImage({ src: t }));
        i++;
        continue;
      }
    }

    // paragraph: gather until blank line or next block construct
    const para: string[] = [raw.trimEnd()];
    i++;
    while (i < lines.length && !isBlockStart(lines, i)) {
      para.push(lines[i].trimEnd());
      i++;
    }
    push('paragraph', para.join('\n').trim());
  }

  return out.length ? out : [{ type: 'paragraph', text: '' }];
}

export function looksLikeMarkdown(text: string): boolean {
  const t = (text ?? '').trim();
  if (!t) return false;
  if (t.includes('\n')) return true;
  if (/^(#{1,6}\s|>\s|[-*+]\s|\d+[.)]\s|```|~~~|\$\$|!\[|\\\[)/.test(t)) return true;
  if (/^\|.*\|/.test(t)) return true;
  if (isEmbedUrl(t) || isImageUrl(t)) return true;
  return false;
}
