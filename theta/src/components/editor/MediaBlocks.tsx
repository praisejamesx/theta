import { useEffect, useRef, useState } from 'react';
import { AtSign, Check, ExternalLink, Image as ImageIcon, Link2, Play, Upload } from 'lucide-react';
import { mathHtml, renderInline } from './InlineText';
import {
  isEmbedUrl,
  isImageUrl,
  isTweetUrl,
  isYouTubeUrl,
  parseEmbed,
  parseImage,
  serializeImage,
} from '../../core/markdown';
import { fileToImage } from '../../core/media';
import { providerFetch } from '../../core/providers';

/* ------------------------------------------------------------------ */
/* Math                                                                */
/* ------------------------------------------------------------------ */

export function MathView({ tex }: { tex: string }) {
  const clean = (tex ?? '').trim();
  if (!clean) {
    return <div className="math-empty">display math — click to write LaTeX, e.g. E = mc^2</div>;
  }
  return (
    <div
      className="math-block"
      data-no-sel
      dangerouslySetInnerHTML={{ __html: mathHtml(clean, true) }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Images                                                              */
/* ------------------------------------------------------------------ */

export function ImageView({ text }: { text: string }) {
  const img = parseImage(text);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    setBroken(false);
  }, [img.src]);
  if (!img.src) {
    return (
      <div className="img-empty">
        <ImageIcon size={16} strokeWidth={1.5} />
        <span>click to add an image — paste a url or upload</span>
      </div>
    );
  }
  return (
    <figure className="img-fig">
      {broken ? (
        <div className="img-broken">
          <ImageIcon size={15} strokeWidth={1.5} />
          <span>image could not load — click to fix the source</span>
        </div>
      ) : (
        <img
          className="img-el"
          src={img.src}
          alt={img.alt}
          loading="lazy"
          draggable={false}
          onError={() => setBroken(true)}
        />
      )}
      {img.caption && <figcaption className="img-cap">{renderInline(img.caption)}</figcaption>}
    </figure>
  );
}

export function ImageEditor({
  text,
  onChange,
  onClose,
}: {
  text: string;
  onChange: (next: string) => void;
  onClose: () => void;
}) {
  const [img, setImg] = useState(() => parseImage(text));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Clicking outside the image editor closes it (changes are already saved live).
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Element | null;
      if (!t) return;
      if (t.closest('.img-editor, .gutter-btn, .type-menu, .doc-insert-wrap')) return;
      closeRef.current();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const update = (patch: Partial<typeof img>) => {
    const next = { ...img, ...patch };
    setImg(next);
    onChange(serializeImage(next));
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErr('');
    try {
      const loaded = await fileToImage(file);
      update({ src: loaded.src, alt: img.alt || loaded.alt });
    } catch {
      setErr('could not read that image');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="img-editor" data-no-sel onClick={(e) => e.stopPropagation()}>
      {img.src ? (
        <img className="img-ed-preview" src={img.src} alt={img.alt} draggable={false} />
      ) : (
        <div className="img-ed-drop">
          <ImageIcon size={20} strokeWidth={1.4} />
          <span>paste an image URL or upload a file</span>
        </div>
      )}
      <div className="img-ed-fields">
        <div className="img-ed-row">
          <input
            className="img-ed-input"
            placeholder="https://… image url"
            value={img.src.startsWith('data:') ? '' : img.src}
            onChange={(e) => update({ src: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onClose();
              if (e.key === 'Escape') onClose();
            }}
          />
          <button
            className="img-ed-btn"
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            title="Upload image"
          >
            <Upload size={12} strokeWidth={1.8} />
            {busy ? 'reading…' : 'upload'}
          </button>
          <button className="img-ed-btn primary" onClick={onClose} title="Done">
            <Check size={12} strokeWidth={1.9} />
            done
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void onFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </div>
        <div className="img-ed-row">
          <input
            className="img-ed-input"
            placeholder="caption (optional)"
            value={img.caption}
            onChange={(e) => update({ caption: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onClose();
              if (e.key === 'Escape') onClose();
            }}
          />
          <input
            className="img-ed-input img-ed-alt"
            placeholder="alt text"
            value={img.alt}
            onChange={(e) => update({ alt: e.target.value })}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onClose();
              if (e.key === 'Escape') onClose();
            }}
          />
        </div>
        {img.src.startsWith('data:') && (
          <div className="img-ed-note">local image — stored encrypted in this document</div>
        )}
        {err && <div className="img-ed-err">{err}</div>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Embeds: X/Twitter, YouTube, article link cards                      */
/* ------------------------------------------------------------------ */

interface TweetData {
  authorName: string;
  handle: string;
  textHtml: string;
  dateText: string;
}

interface LinkPreview {
  title: string;
  description: string;
  image: string;
}

const tweetCache = new Map<string, Promise<TweetData | null>>();
const linkCache = new Map<string, LinkPreview | null>();

function escapeText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escapeAttr(s: string): string {
  return escapeText(s).replace(/"/g, '&quot;');
}

function sanitizeInlineHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const allowed = new Set(['A', 'BR', 'B', 'STRONG', 'I', 'EM', 'SPAN']);
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return escapeText(node.textContent ?? '');
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE') return '';
    if (!allowed.has(tag)) {
      return Array.from(el.childNodes).map(walk).join('');
    }
    if (tag === 'BR') return '<br/>';
    const inner = Array.from(el.childNodes).map(walk).join('');
    if (tag === 'A') {
      const href = el.getAttribute('href') || '';
      if (/^https?:\/\//i.test(href)) {
        return `<a href="${escapeAttr(href)}" target="_blank" rel="noreferrer">${inner}</a>`;
      }
      return inner;
    }
    return `<${tag.toLowerCase()}>${inner}</${tag.toLowerCase()}>`;
  };
  return Array.from(doc.body.childNodes).map(walk).join('');
}

function fetchTweet(url: string): Promise<TweetData | null> {
  const cached = tweetCache.get(url);
  if (cached) return cached;
  const promise = (async (): Promise<TweetData | null> => {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    try {
      const endpoint = `https://publish.twitter.com/oembed?omit_script=1&dnt=true&url=${encodeURIComponent(url)}`;
      const res = await providerFetch(endpoint, { signal: ctrl.signal });
      if (!res.ok) return null;
      const j: any = await res.json();
      const doc = new DOMParser().parseFromString(String(j.html ?? ''), 'text/html');
      const p = doc.querySelector('p');
      const dateA = doc.querySelector('a');
      const authorUrl = String(j.author_url ?? '');
      const handle = authorUrl.split('/').filter(Boolean).pop() ?? '';
      const textHtml = sanitizeInlineHtml(p?.innerHTML ?? '');
      return {
        authorName: String(j.author_name ?? handle ?? 'post'),
        handle,
        textHtml,
        dateText: (dateA?.textContent ?? '').trim(),
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  })();
  tweetCache.set(url, promise);
  return promise;
}

function handleFromTweetUrl(url: string): string {
  try {
    const u = new URL(url);
    const m = /^\/([^/]+)\/status\//.exec(u.pathname);
    return m ? m[1] : '';
  } catch {
    return '';
  }
}

function TweetEmbed({ url }: { url: string }) {
  const [data, setData] = useState<TweetData | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    setData(undefined);
    fetchTweet(url).then((d) => {
      if (alive) setData(d);
    });
    return () => {
      alive = false;
    };
  }, [url]);

  const fallbackHandle = handleFromTweetUrl(url);
  const handle = data?.handle || fallbackHandle;
  const author = data?.authorName || (handle ? `@${handle}` : 'post on X');

  return (
    <div className={`tweet-card ${data === undefined ? 'is-loading' : ''}`}>
      <div className="tweet-head">
        <span className="tweet-avatar" aria-hidden>
          {author.replace(/^@/, '').slice(0, 1).toUpperCase() || <AtSign size={13} />}
        </span>
        <div className="tweet-who">
          <span className="tweet-name">{author}</span>
          {handle && <span className="tweet-handle">@{handle}</span>}
        </div>
        <a
          className="tweet-open"
          href={url}
          target="_blank"
          rel="noreferrer"
          data-no-sel
          title="Open on X"
        >
          <ExternalLink size={12} strokeWidth={1.7} />
        </a>
      </div>
      {data === undefined && (
        <div className="tweet-loading">
          <span />
          <span />
          <span />
        </div>
      )}
      {data === null && (
        <div className="tweet-fallback">
          <span>this post could not be loaded here.</span>
          <a href={url} target="_blank" rel="noreferrer" data-no-sel>
            view on X
          </a>
        </div>
      )}
      {data && (
        <>
          <div className="tweet-body" dangerouslySetInnerHTML={{ __html: data.textHtml }} />
          <div className="tweet-foot">
            {data.dateText && <span>{data.dateText}</span>}
            <a href={url} target="_blank" rel="noreferrer" data-no-sel>
              view on X
            </a>
          </div>
        </>
      )}
    </div>
  );
}

function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname.replace(/^www\./, '') === 'youtu.be') {
      return u.pathname.split('/').filter(Boolean)[0] ?? null;
    }
    if (u.searchParams.get('v')) return u.searchParams.get('v');
    const m = /^\/(?:shorts|embed|live|v)\/([^/?#]+)/.exec(u.pathname);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

function YouTubeEmbed({ url }: { url: string }) {
  const id = youtubeId(url);
  if (!id) return <LinkCard url={url} />;
  return (
    <div className="yt-embed" data-no-sel>
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}`}
        title="YouTube video"
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
      />
      <a className="yt-open" href={url} target="_blank" rel="noreferrer">
        <Play size={11} strokeWidth={1.9} />
        open on YouTube
      </a>
    </div>
  );
}

function fetchLinkPreview(url: string): Promise<LinkPreview | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  return providerFetch(url, {
    signal: ctrl.signal,
    headers: { Accept: 'text/html,application/xhtml+xml' },
  })
    .then((res) => {
      if (!res.ok) return null;
      return res.text();
    })
    .then((html) => {
      if (!html) return null;
      const doc = new DOMParser().parseFromString(html.slice(0, 300_000), 'text/html');
      const meta = (sel: string) => doc.querySelector(sel)?.getAttribute('content')?.trim() ?? '';
      const ogTitle = meta('meta[property="og:title"]') || meta('meta[name="twitter:title"]');
      const title = ogTitle || doc.querySelector('title')?.textContent?.trim() || '';
      const description =
        meta('meta[property="og:description"]') ||
        meta('meta[name="description"]') ||
        meta('meta[name="twitter:description"]');
      const rawImage = meta('meta[property="og:image"]') || meta('meta[name="twitter:image"]');
      let image = '';
      if (rawImage) {
        try {
          const abs = new URL(rawImage, url);
          if (abs.protocol === 'http:' || abs.protocol === 'https:') image = abs.href;
        } catch {
          image = '';
        }
      }
      if (!title && !description) return null;
      return { title, description, image };
    })
    .catch(() => null)
    .finally(() => clearTimeout(timer));
}

function LinkCard({ url, titleHint }: { url: string; titleHint?: string }) {
  const [preview, setPreview] = useState<LinkPreview | null | undefined>(() =>
    linkCache.has(url) ? (linkCache.get(url) ?? null) : undefined,
  );
  useEffect(() => {
    if (linkCache.has(url)) {
      setPreview(linkCache.get(url) ?? null);
      return;
    }
    let alive = true;
    setPreview(undefined);
    fetchLinkPreview(url).then((p) => {
      linkCache.set(url, p);
      if (alive) setPreview(p);
    });
    return () => {
      alive = false;
    };
  }, [url]);

  let host = '';
  let path = '';
  try {
    const u = new URL(url);
    host = u.hostname.replace(/^www\./, '');
    path = u.pathname === '/' ? '' : u.pathname;
  } catch {
    host = url;
  }
  const title = titleHint || preview?.title || host || url;
  const description = preview?.description || '';
  const image = preview?.image || '';

  return (
    <a className="link-card" href={url} target="_blank" rel="noreferrer" data-no-sel>
      <div className="link-card-text">
        <div className="link-card-host">
          <Link2 size={11} strokeWidth={1.8} />
          <span>{host}</span>
        </div>
        <div className="link-card-title">{title}</div>
        {description && <div className="link-card-desc">{description}</div>}
        {preview === undefined && !titleHint && (
          <div className="link-card-skeleton">
            <span />
            <span />
          </div>
        )}
        {path && <div className="link-card-url">{path.length > 48 ? path.slice(0, 46) + '…' : path}</div>}
      </div>
      {image && (
        <div className="link-card-thumb">
          <img
            src={image}
            alt=""
            loading="lazy"
            draggable={false}
            onError={(e) => {
              (e.currentTarget.parentElement as HTMLElement | null)?.remove();
            }}
          />
        </div>
      )}
    </a>
  );
}

export function normalizeUrl(raw: string): string {
  const t = (raw ?? '').trim();
  if (!t) return '';
  if (/^https?:\/\//i.test(t)) return t;
  if (/^[\w-]+(\.[\w-]+)+(\/|$)/.test(t)) return `https://${t}`;
  return t;
}

export function isLikelyHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(normalizeUrl(url));
}

export function EmbedView({ text }: { text: string }) {
  const parsed = parseEmbed(text);
  const norm = normalizeUrl(parsed.url);
  if (!norm) {
    return (
      <div className="embed-empty">
        <AtSign size={15} strokeWidth={1.5} />
        <span>click to paste a link — X, YouTube, or any article</span>
      </div>
    );
  }
  if (!isLikelyHttpUrl(norm)) {
    return (
      <div className="embed-empty">
        <Link2 size={15} strokeWidth={1.5} />
        <span>not a link yet — click to edit</span>
      </div>
    );
  }
  if (isTweetUrl(norm)) return <TweetEmbed url={norm} />;
  if (isYouTubeUrl(norm)) return <YouTubeEmbed url={norm} />;
  return <LinkCard url={norm} titleHint={parsed.title} />;
}

export function isEmbeddableInput(raw: string): boolean {
  const norm = normalizeUrl(raw);
  if (!isLikelyHttpUrl(norm)) return false;
  return isEmbedUrl(norm) || isImageUrl(norm) || true;
}

/* ------------------------------------------------------------------ */
/* Tables                                                              */
/* ------------------------------------------------------------------ */

interface ParsedTable {
  headers: string[];
  rows: string[][];
  aligns: ('left' | 'center' | 'right')[];
}

function splitRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}

function parseAlign(cell: string): 'left' | 'center' | 'right' {
  const t = cell.trim();
  const left = t.startsWith(':');
  const right = t.endsWith(':');
  if (left && right) return 'center';
  if (right) return 'right';
  return 'left';
}

export function parseTable(text: string): ParsedTable {
  const lines = (text ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes('|'));
  if (!lines.length) return { headers: [], rows: [], aligns: [] };
  const isSep = (line: string) =>
    /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);
  const headers = splitRow(lines[0]);
  let aligns: ('left' | 'center' | 'right')[] = headers.map(() => 'left');
  let start = 1;
  if (lines[1] && isSep(lines[1])) {
    aligns = splitRow(lines[1]).map(parseAlign);
    start = 2;
  }
  const rows = lines.slice(start).filter((l) => !isSep(l)).map(splitRow);
  const cols = Math.max(headers.length, ...rows.map((r) => r.length));
  const pad = (r: string[]) => Array.from({ length: cols }, (_, i) => r[i] ?? '');
  return {
    headers: pad(headers),
    rows: rows.map(pad),
    aligns: Array.from({ length: cols }, (_, i) => aligns[i] ?? 'left'),
  };
}

export function TableView({ text }: { text: string }) {
  const t = parseTable(text);
  if (!t.headers.length || (!t.rows.length && !t.headers.some(Boolean))) {
    return <div className="table-empty">markdown table — rows separated by newlines, cells by |</div>;
  }
  return (
    <div className="table-wrap" data-no-sel>
      <table className="blk-table">
        <thead>
          <tr>
            {t.headers.map((h, i) => (
              <th key={i} style={{ textAlign: t.aligns[i] }}>
                {renderInline(h) || '\u00A0'}
              </th>
            ))}
          </tr>
        </thead>
        {t.rows.length > 0 && (
          <tbody>
            {t.rows.map((r, ri) => (
              <tr key={ri}>
                {r.map((c, ci) => (
                  <td key={ci} style={{ textAlign: t.aligns[ci] }}>
                    {renderInline(c) || '\u00A0'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        )}
      </table>
    </div>
  );
}
