import type { ReactNode } from 'react';
import katex from 'katex';

export function mathHtml(tex: string, display = false): string {
  try {
    return katex.renderToString(tex ?? '', {
      displayMode: display,
      throwOnError: false,
      strict: false,
      trust: false,
      output: 'html',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'invalid expression';
    return `<code>${escapeHtml(msg)}</code>`;
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeHref(raw: string): string | null {
  const href = raw.trim().replace(/^<|>$/g, '');
  if (/^(https?:|mailto:)/i.test(href)) return href;
  if (/^(\/|#|\.)/.test(href)) return href;
  return null;
}

// A fresh RegExp per call — renderInline recurses for link text, and a shared
// global regex's lastIndex would be clobbered by the nested call.
function makeInlineRe(): RegExp {
  return /(\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|(?<!\$)\$(?!\$)[^\s$](?:[^$\n]*?[^\s$])?\$(?!\$)|\\\((?:[^\\]|\\.)+?\\\)|~~[^~\n]+~~|==[^=\n]+==|!\[[^\]]*\]\([^)\s]+\)|\[[^\]]+\]\([^)\s]+\)|\*[^*\n]+\*|(?<![\w])_[^_\n]+_(?![\w]))/g;
}

/** Renders inline markdown: bold, italic, underline-bold, strike, highlight,
 * code, links, inline images and $LaTeX$ / \(LaTeX\). */
export function renderInline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const src = text ?? '';
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  const re = makeInlineRe();
  while ((m = re.exec(src))) {
    if (m.index > last) out.push(src.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('***') && tok.endsWith('***')) {
      out.push(
        <strong key={k++}>
          <em>{tok.slice(3, -3)}</em>
        </strong>,
      );
    } else if ((tok.startsWith('**') && tok.endsWith('**')) || (tok.startsWith('__') && tok.endsWith('__'))) {
      out.push(<strong key={k++}>{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith('`')) {
      out.push(
        <code key={k++} className="inline-code">
          {tok.slice(1, -1)}
        </code>,
      );
    } else if (tok.startsWith('$') || tok.startsWith('\\(')) {
      const tex = tok.startsWith('$') ? tok.slice(1, -1) : tok.slice(2, -2);
      out.push(
        <span
          key={k++}
          className="math-inline"
          dangerouslySetInnerHTML={{ __html: mathHtml(tex, false) }}
        />,
      );
    } else if (tok.startsWith('~~')) {
      out.push(<s key={k++}>{tok.slice(2, -2)}</s>);
    } else if (tok.startsWith('==')) {
      out.push(<mark key={k++}>{tok.slice(2, -2)}</mark>);
    } else if (tok.startsWith('![')) {
      const mm = /^!\[([^\]]*)\]\(([^)\s]+)\)$/.exec(tok);
      const href = mm ? safeHref(mm[2]) : null;
      if (mm && href) {
        out.push(<img key={k++} className="inline-img" src={href} alt={mm[1] || ''} loading="lazy" />);
      } else out.push(tok);
    } else if (tok.startsWith('[')) {
      const mm = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(tok);
      const href = mm ? safeHref(mm[2]) : null;
      if (mm && href) {
        out.push(
          <a key={k++} href={href} target="_blank" rel="noreferrer" data-no-sel>
            {renderInline(mm[1])}
          </a>,
        );
      } else out.push(tok);
    } else {
      out.push(<em key={k++}>{tok.slice(1, -1)}</em>);
    }
    last = m.index + tok.length;
  }
  if (last < src.length) out.push(src.slice(last));
  return out;
}
