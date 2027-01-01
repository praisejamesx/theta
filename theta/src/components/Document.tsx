import { useEffect, useRef, useState } from 'react';
import { useStoreActions, useActiveChat, useUI } from '../core/store';
import { getVectorsForBlock, blocksToMarkdown, normalizeBlockType } from '../core/ops';
import type { Block, BlockType, VectorType } from '../core/types';
import type { LucideIcon } from 'lucide-react';
import {
  Bold,
  Italic,
  Code,
  Link2,
  Lock,
  CircleSlash,
  HelpCircle,
  GitBranch,
  Diamond,
  Plus,
  X,
  Type,
  Heading1,
  Heading2,
  Heading3,
  Quote,
  List,
  ListOrdered,
  Minus,
  FileDown,
  Check,
} from 'lucide-react';

const VECTOR_META: { type: VectorType; label: string; icon: LucideIcon }[] = [
  { type: 'preserve', label: 'preserve', icon: Lock },
  { type: 'objection', label: 'objection', icon: CircleSlash },
  { type: 'question', label: 'question', icon: HelpCircle },
  { type: 'alternative', label: 'alternative', icon: GitBranch },
  { type: 'reference', label: 'reference', icon: Link2 },
  { type: 'thought', label: 'thought', icon: Diamond },
];

function vectorMeta(type: VectorType) {
  return VECTOR_META.find((v) => v.type === type) ?? VECTOR_META[5];
}

const BLOCK_MENU: { type: BlockType; label: string; icon: LucideIcon; hint: string }[] = [
  { type: 'paragraph', label: 'Text', icon: Type, hint: '' },
  { type: 'h1', label: 'Heading 1', icon: Heading1, hint: '# ' },
  { type: 'h2', label: 'Heading 2', icon: Heading2, hint: '## ' },
  { type: 'h3', label: 'Heading 3', icon: Heading3, hint: '### ' },
  { type: 'bullet', label: 'Bulleted list', icon: List, hint: '- ' },
  { type: 'numbered', label: 'Numbered list', icon: ListOrdered, hint: '1. ' },
  { type: 'quote', label: 'Quote', icon: Quote, hint: '> ' },
  { type: 'code', label: 'Code', icon: Code, hint: '```' },
  { type: 'divider', label: 'Divider', icon: Minus, hint: '---' },
];

const GLYPH: Record<BlockType, string> = {
  paragraph: '¶',
  h1: 'H1',
  h2: 'H2',
  h3: 'H3',
  quote: '”',
  bullet: '•',
  numbered: '1.',
  code: '</>',
  divider: '—',
};

const PLACEHOLDER: Record<BlockType, string> = {
  paragraph: 'Write…',
  h1: 'Heading 1',
  h2: 'Heading 2',
  h3: 'Heading 3',
  quote: 'Quote',
  code: 'Code',
  bullet: 'List item',
  numbered: 'List item',
  divider: '',
};

interface SelState {
  blockId: string;
  excerpt: string;
  x: number;
  y: number;
  y2: number;
  inEdit: boolean;
  start?: number;
  end?: number;
}

function inline(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const pattern =
    /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*|_[^_\n]+_|~~[^~]+~~|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = pattern.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) out.push(<strong key={k++}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith('`'))
      out.push(
        <code key={k++} className="inline-code">
          {tok.slice(1, -1)}
        </code>,
      );
    else if (tok.startsWith('~~')) out.push(<s key={k++}>{tok.slice(2, -2)}</s>);
    else if (tok.startsWith('[')) {
      const mm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok);
      if (mm)
        out.push(
          <a key={k++} href={mm[2]} target="_blank" rel="noreferrer">
            {mm[1]}
          </a>,
        );
      else out.push(tok);
    } else out.push(<em key={k++}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function Document() {
  const chat = useActiveChat();
  const ui = useUI();
  const {
    selectBlock,
    replaceBlock,
    convertBlock,
    deleteBlock,
    insertBlock,
    attachVector,
    removeVector,
    renameActiveChat,
  } = useStoreActions();

  const [title, setTitle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [typeMenuFor, setTypeMenuFor] = useState<string | null>(null);
  const [sel, setSel] = useState<SelState | null>(null);
  const [vectorDraft, setVectorDraft] = useState<{
    type: VectorType;
    content: string;
    url: string;
  } | null>(null);

  const editRef = useRef<HTMLTextAreaElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const caretRef = useRef<'start' | 'end'>('end');
  const skipBlurRef = useRef<string | null>(null);

  // Reset local editing state when switching documents
  useEffect(() => {
    setTitle(chat && chat.title !== 'untitled' ? chat.title : '');
    setEditingId(null);
    setEditText('');
    setTypeMenuFor(null);
    setSel(null);
    setVectorDraft(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat?.id]);

  // Auto-grow the active textarea
  useEffect(() => {
    const el = editRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [editText, editingId]);

  // Focus + caret position when entering edit mode
  useEffect(() => {
    if (editingId && editRef.current) {
      const el = editRef.current;
      el.focus();
      const pos = caretRef.current === 'start' ? 0 : el.value.length;
      el.setSelectionRange(pos, pos);
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [editingId]);

  // Dismiss floating menus on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (toolbarRef.current && toolbarRef.current.contains(t)) return;
      setSel((cur) => (cur ? null : cur));
      setVectorDraft((cur) => (cur ? null : cur));
      if (typeMenuFor) {
        const menu = document.querySelector('.type-menu');
        const gutter = (e.target as Element).closest?.('.gutter-btn');
        if ((!menu || !menu.contains(t)) && !gutter) setTypeMenuFor(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [typeMenuFor]);

  if (!chat) return null;

  const words = chat.blocks.reduce((n, b) => {
    if (!b.text) return n;
    return n + b.text.trim().split(/\s+/).filter(Boolean).length;
  }, 0);
  const chars = chat.blocks.reduce((n, b) => n + (b.text?.length ?? 0), 0);
  const readMin = words === 0 ? 0 : Math.max(1, Math.round(words / 220));

  const listNumbers: Record<string, number> = {};
  let counter = 0;
  for (const b of chat.blocks) {
    if (normalizeBlockType(b.type) === 'numbered') {
      counter += 1;
      listNumbers[b.id] = counter;
    } else {
      counter = 0;
    }
  }

  const handleExport = () => {
    const md = blocksToMarkdown(chat);
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const fname = (chat.title && chat.title !== 'untitled' ? chat.title : 'untitled')
      .replace(/\s+/g, '_')
      .toLowerCase();
    a.download = `${fname}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const startEdit = (block: Block) => {
    selectBlock(block.id);
    setTypeMenuFor(null);
    skipBlurRef.current = null;
    caretRef.current = 'end';
    setEditingId(block.id);
    setEditText(block.text);
  };

  const blurEdit = (block: Block) => {
    if (skipBlurRef.current === block.id) {
      skipBlurRef.current = null;
      return;
    }
    if (editingId !== block.id) return;
    if (editText !== block.text) replaceBlock(block.id, editText);
    setEditingId(null);
  };

  const handleEditChange = (
    e: React.ChangeEvent<HTMLTextAreaElement>,
    block: Block,
  ) => {
    const val = e.target.value;
    const type = normalizeBlockType(block.type);

    if (type === 'paragraph') {
      const m = /^(#{1,3}|>|[-*]|1\.) $/.exec(val);
      if (m) {
        const map: Record<string, BlockType> = {
          '#': 'h1',
          '##': 'h2',
          '###': 'h3',
          '>': 'quote',
          '-': 'bullet',
          '*': 'bullet',
          '1.': 'numbered',
        };
        convertBlock(block.id, map[m[1]], '');
        setEditText('');
        return;
      }
      if (val === '```') {
        convertBlock(block.id, 'code', '');
        setEditText('');
        return;
      }
      if (val === '---') {
        skipBlurRef.current = block.id;
        convertBlock(block.id, 'divider', '');
        const nb = insertBlock('', 'paragraph', block.id);
        caretRef.current = 'start';
        setEditText('');
        setEditingId(nb.id);
        return;
      }
    }
    setEditText(val);
  };

  const handleEditKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    block: Block,
  ) => {
    const type = normalizeBlockType(block.type);

    if (e.key === 'Escape') {
      e.preventDefault();
      blurEdit(block);
      return;
    }

    if (e.key === 'Enter' && !e.shiftKey && type !== 'code') {
      e.preventDefault();
      const el = e.currentTarget;
      const pos = el.selectionStart;
      const before = editText.slice(0, pos);
      const after = editText.slice(pos);
      const isList = type === 'bullet' || type === 'numbered';

      if (isList && editText === '') {
        convertBlock(block.id, 'paragraph', '');
        setEditText('');
        return;
      }
      if (editText === '' && !isList) {
        // Enter on an empty line — move the cursor down to a fresh paragraph
        // below, so pressing Enter repeatedly walks down the page.
        skipBlurRef.current = block.id;
        const nb = insertBlock('', 'paragraph', block.id);
        caretRef.current = 'start';
        setEditText('');
        setEditingId(nb.id);
        setTypeMenuFor(null);
        return;
      }

      skipBlurRef.current = block.id;
      replaceBlock(block.id, before);
      const nextType: BlockType = isList ? type : 'paragraph';
      const nb = insertBlock(after, nextType, block.id);
      caretRef.current = 'start';
      setEditText(after);
      setEditingId(nb.id);
      setTypeMenuFor(null);
      return;
    }

    if (e.key === 'Backspace' && editText === '' && chat.blocks.length > 1) {
      e.preventDefault();
      skipBlurRef.current = block.id;
      const idx = chat.blocks.findIndex((b) => b.id === block.id);
      const prev = chat.blocks[idx - 1];
      deleteBlock(block.id);
      if (prev) {
        caretRef.current = 'end';
        setEditText(prev.text);
        setEditingId(prev.id);
      } else {
        setEditingId(null);
      }
    }
  };

  const applyType = (block: Block, type: BlockType) => {
    setTypeMenuFor(null);
    const nextText = type === 'divider' ? '' : block.text;
    convertBlock(block.id, type, nextText);
    if (type !== 'divider' && type !== 'code') {
      caretRef.current = 'end';
      setEditText(nextText);
      setEditingId(block.id);
    } else if (type === 'code') {
      caretRef.current = 'end';
      setEditText(nextText);
      setEditingId(block.id);
    }
  };

  const addBlockAfter = (block: Block) => {
    const nb = insertBlock('', 'paragraph', block.id);
    caretRef.current = 'end';
    selectBlock(nb.id);
    setEditText('');
    setEditingId(nb.id);
    setTypeMenuFor(null);
  };

  const captureViewSelection = (
    e: React.MouseEvent<HTMLDivElement>,
    block: Block,
  ) => {
    if (editingId === block.id) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-no-sel]')) return;
    const selection = window.getSelection();
    const text = selection?.toString() ?? '';
    if (!selection || selection.rangeCount === 0 || !text.trim()) return;
    const anchor = selection.anchorNode;
    if (!anchor || !e.currentTarget.contains(anchor)) return;
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    const x = clamp(rect.left + rect.width / 2, 190, window.innerWidth - 190);
    const y = Math.max(rect.top, 64);
    const y2 = rect.bottom;
    setSel({ blockId: block.id, excerpt: text, x, y, y2, inEdit: false });
    setVectorDraft(null);
  };

  const captureEditSelection = (el: HTMLTextAreaElement, block: Block) => {
    if (el.selectionStart === el.selectionEnd) {
      setSel((prev) => (prev?.blockId === block.id ? null : prev));
      return;
    }
    const excerpt = el.value.slice(el.selectionStart, el.selectionEnd);
    if (!excerpt.trim()) return;
    const r = el.getBoundingClientRect();
    const x = clamp(r.left + r.width / 2, 190, window.innerWidth - 190);
    const y = Math.max(r.top, 64);
    const y2 = r.top + Math.min(r.height, 30);
    setSel({
      blockId: block.id,
      excerpt,
      x,
      y,
      y2,
      inEdit: true,
      start: el.selectionStart,
      end: el.selectionEnd,
    });
    setVectorDraft(null);
  };

  const applyFormat = (kind: 'bold' | 'italic' | 'code') => {
    if (!sel) return;
    const markers: Record<string, [string, string]> = {
      bold: ['**', '**'],
      italic: ['*', '*'],
      code: ['`', '`'],
    };
    const [b, a] = markers[kind];

    if (editingId === sel.blockId) {
      const start = sel.start ?? 0;
      const end = sel.end ?? 0;
      const next =
        editText.slice(0, start) + b + editText.slice(start, end) + a + editText.slice(end);
      setEditText(next);
      requestAnimationFrame(() => {
        const el = editRef.current;
        if (el) {
          el.focus();
          const s = start + b.length;
          el.setSelectionRange(s, s + (end - start));
        }
      });
    } else {
      const block = chat.blocks.find((x) => x.id === sel.blockId);
      if (!block) return;
      const idx = block.text.indexOf(sel.excerpt);
      if (idx === -1) return;
      const next =
        block.text.slice(0, idx) +
        b +
        sel.excerpt +
        a +
        block.text.slice(idx + sel.excerpt.length);
      replaceBlock(block.id, next);
    }
    setSel(null);
  };

  const openVectorDraft = (type: VectorType) => {
    if (!sel) return;
    setVectorDraft({ type, content: '', url: '' });
  };

  const submitVector = () => {
    if (!sel || !vectorDraft) return;
    const url = vectorDraft.url.trim();
    attachVector(
      vectorDraft.type,
      sel.blockId,
      vectorDraft.content.trim(),
      url ? { kind: 'url', value: url } : undefined,
      sel.excerpt,
    );
    setVectorDraft(null);
    setSel(null);
  };

  const renderBlockView = (block: Block, type: BlockType, num?: number) => {
    const text = block.text ?? '';
    switch (type) {
      case 'h1':
        return <h1 className="blk blk-h1">{inline(text)}</h1>;
      case 'h2':
        return <h2 className="blk blk-h2">{inline(text)}</h2>;
      case 'h3':
        return <h3 className="blk blk-h3">{inline(text)}</h3>;
      case 'quote':
        return <blockquote className="blk blk-quote">{inline(text)}</blockquote>;
      case 'code':
        return (
          <pre className="blk blk-code">
            <code>{text}</code>
          </pre>
        );
      case 'bullet':
        return (
          <div className="blk blk-list">
            <span className="blk-marker">•</span>
            <span className="blk-list-text">{inline(text)}</span>
          </div>
        );
      case 'numbered':
        return (
          <div className="blk blk-list">
            <span className="blk-marker">{num ?? 1}.</span>
            <span className="blk-list-text">{inline(text)}</span>
          </div>
        );
      case 'divider':
        return <hr className="blk-divider" />;
      default:
        return <p className="blk blk-p">{inline(text)}</p>;
    }
  };

  return (
    <div className="document-scroll">
      <div className="doc-page">
        <div className="doc-title-row">
          <input
            className="doc-title"
            value={title}
            placeholder="untitled"
            spellCheck={false}
            onChange={(e) => {
              const v = e.target.value;
              setTitle(v);
              renameActiveChat(v.trim() || 'untitled');
            }}
          />
          <div className="doc-meta">
            <div className="doc-meta-left">
              <span>{words} words</span>
              <span className="doc-meta-dot" />
              <span>{chars} characters</span>
              <span className="doc-meta-dot" />
              <span>{readMin} min read</span>
            </div>
            <button className="doc-action" onClick={handleExport} title="Export markdown">
              <FileDown size={12} strokeWidth={1.75} />
              <span>export .md</span>
            </button>
          </div>
        </div>

        <div className="doc-blocks">
          {chat.blocks.length === 0 && (
            <button
              className="doc-empty"
              onClick={() => {
                const nb = insertBlock('', 'paragraph');
                caretRef.current = 'end';
                selectBlock(nb.id);
                setEditText('');
                setEditingId(nb.id);
              }}
            >
              <span className="doc-empty-line">Begin with a sentence.</span>
              <span className="doc-empty-hint">
                write directly — or ask theta on the right to draft with you
              </span>
            </button>
          )}

          {chat.blocks.map((block) => {
            const type = normalizeBlockType(block.type);
            const vectors = getVectorsForBlock(chat, block.id);
            const isEditing = editingId === block.id;
            const isSelected = ui.selectedBlockId === block.id;

            const textarea = (
              <textarea
                ref={editRef}
                className={`blk-textarea blk-t-${type}`}
                value={editText}
                placeholder={PLACEHOLDER[type]}
                spellCheck
                rows={1}
                onChange={(e) => handleEditChange(e, block)}
                onKeyDown={(e) => handleEditKeyDown(e, block)}
                onBlur={() => blurEdit(block)}
                onSelect={(e) => captureEditSelection(e.currentTarget, block)}
                onMouseUp={(e) => captureEditSelection(e.currentTarget, block)}
              />
            );

            return (
              <div
                key={block.id}
                data-block-id={block.id}
                className={`doc-block ${isSelected ? 'is-selected' : ''} ${
                  isEditing ? 'is-editing' : ''
                } type-${type}`}
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (target.closest('[data-no-sel]')) return;
                  if (target.closest('.type-menu')) return;
                  selectBlock(block.id);
                  if (type === 'divider' || isEditing) return;
                  if (window.getSelection()?.toString().trim()) return;
                  startEdit(block);
                }}
                onMouseUp={(e) => captureViewSelection(e, block)}
              >
                <div className="block-gutter" data-no-sel>
                  <button
                    className="gutter-btn"
                    title="Change block type"
                    onClick={(e) => {
                      e.stopPropagation();
                      setTypeMenuFor(typeMenuFor === block.id ? null : block.id);
                      setSel(null);
                    }}
                  >
                    <span className="gutter-glyph">{GLYPH[type]}</span>
                  </button>
                  <button
                    className="gutter-btn gutter-add"
                    title="Insert block below"
                    onClick={(e) => {
                      e.stopPropagation();
                      addBlockAfter(block);
                    }}
                  >
                    <Plus size={12} strokeWidth={1.75} />
                  </button>
                </div>

                {isEditing ? (
                  type === 'bullet' || type === 'numbered' ? (
                    <div className="blk-list-edit">
                      <span className="blk-marker">
                        {type === 'bullet' ? '•' : `${listNumbers[block.id] ?? 1}.`}
                      </span>
                      {textarea}
                    </div>
                  ) : (
                    textarea
                  )
                ) : (
                  <div className="blk-view">{renderBlockView(block, type, listNumbers[block.id])}</div>
                )}

                {typeMenuFor === block.id && (
                  <div className="type-menu" data-no-sel onClick={(e) => e.stopPropagation()}>
                    <div className="type-menu-label">turn into</div>
                    {BLOCK_MENU.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.type}
                          className={`type-menu-item ${type === item.type ? 'active' : ''}`}
                          onClick={() => applyType(block, item.type)}
                        >
                          <Icon size={14} strokeWidth={1.75} />
                          <span>{item.label}</span>
                          <span className="hint">{item.hint}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {vectors.length > 0 && (
                  <div className="vector-row" data-no-sel>
                    {vectors.map((v) => {
                      const meta = vectorMeta(v.type);
                      const Icon = meta.icon;
                      const summary = v.content || v.excerpt || '';
                      return (
                        <span
                          key={v.id}
                          className={`vector-chip ${v.type}`}
                          title={[v.type, v.content, v.excerpt ? `“${v.excerpt}”` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        >
                          <Icon size={11} strokeWidth={1.9} />
                          <span className="vector-chip-type">{meta.label}</span>
                          {summary && <span className="vector-chip-content">{summary}</span>}
                          {v.source?.kind === 'url' && (
                            <a
                              className="vector-chip-link"
                              href={v.source.value}
                              target="_blank"
                              rel="noreferrer"
                              title="Open source"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <Link2 size={11} strokeWidth={1.9} />
                            </a>
                          )}
                          <button
                            className="vector-chip-x"
                            title="Remove vector"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeVector(v.id);
                            }}
                          >
                            <X size={10} strokeWidth={2} />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Floating selection toolbar */}
      {sel && (
        <div
          ref={toolbarRef}
          className={`sel-toolbar ${vectorDraft ? 'below' : 'above'}`}
          style={
            vectorDraft
              ? { left: sel.x, top: sel.y2 + 10 }
              : { left: sel.x, top: sel.y - 10 }
          }
        >
          <div className="sel-row">
            <button
              className="sel-btn"
              title="Bold"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFormat('bold')}
            >
              <Bold size={13} strokeWidth={1.9} />
            </button>
            <button
              className="sel-btn"
              title="Italic"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFormat('italic')}
            >
              <Italic size={13} strokeWidth={1.9} />
            </button>
            <button
              className="sel-btn"
              title="Inline code"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => applyFormat('code')}
            >
              <Code size={13} strokeWidth={1.9} />
            </button>
            <span className="sel-sep" />
            <span className="sel-hint">vector</span>
            {VECTOR_META.map((v) => {
              const Icon = v.icon;
              return (
                <button
                  key={v.type}
                  className={`sel-btn ${vectorDraft?.type === v.type ? 'active' : ''}`}
                  title={v.label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => openVectorDraft(v.type)}
                >
                  <Icon size={13} strokeWidth={1.8} />
                </button>
              );
            })}
          </div>

          {vectorDraft && (
            <div className="sel-vector-form">
              <div className="sel-vector-head">
                <span>{vectorDraft.type}</span>
                <button
                  className="sel-close"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setVectorDraft(null);
                    setSel(null);
                  }}
                >
                  <X size={12} strokeWidth={1.9} />
                </button>
              </div>
              <div className="sel-excerpt">
                {sel.excerpt.length > 110 ? sel.excerpt.slice(0, 107).trimEnd() + '…' : sel.excerpt}
              </div>
              <input
                autoFocus
                placeholder={`what should theta know about this ${vectorDraft.type}?`}
                value={vectorDraft.content}
                onChange={(e) =>
                  setVectorDraft({ ...vectorDraft, content: e.target.value })
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitVector();
                  }
                  if (e.key === 'Escape') {
                    setVectorDraft(null);
                    setSel(null);
                  }
                }}
              />
              <input
                placeholder="source url (optional)"
                value={vectorDraft.url}
                onChange={(e) => setVectorDraft({ ...vectorDraft, url: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitVector();
                  }
                  if (e.key === 'Escape') {
                    setVectorDraft(null);
                    setSel(null);
                  }
                }}
              />
              <div className="sel-form-actions">
                <button
                  className="mini-btn"
                  onClick={() => {
                    setVectorDraft(null);
                    setSel(null);
                  }}
                >
                  cancel
                </button>
                <button className="mini-btn primary" onClick={submitVector}>
                  <Check size={12} strokeWidth={2} />
                  attach {vectorDraft.type}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
