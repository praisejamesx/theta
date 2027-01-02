import { useEffect, useRef, useState } from 'react';
import { useStoreActions, useActiveChat, useUI } from '../core/store';
import { getVectorsForBlock, blocksToMarkdown, normalizeBlockType } from '../core/ops';
import type { Block, BlockId, BlockType, Vector, VectorType, VersionSnapshot } from '../core/types';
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
  Sigma,
  LineChart,
  CandlestickChart,
  PieChart,
  Image as ImageIcon,
  AtSign,
  Table2,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { renderInline } from './editor/InlineText';
import { ChartBlock, ChartView, parseChart, switchChartType } from './editor/ChartView';
import type { ChartType } from './editor/ChartView';
import { VectorMarker } from './editor/VectorMarker';
import { VectorAnnotationMenu } from './editor/VectorAnnotationMenu';
import {
  EmbedView,
  ImageEditor,
  ImageView,
  MathView,
  TableView,
} from './editor/MediaBlocks';
import {
  CHART_FINANCE_TEMPLATE,
  CHART_LINE_TEMPLATE,
  CHART_PIE_TEMPLATE,
  TABLE_TEMPLATE,
} from '../core/templates';
import {
  isBareUrl,
  isEmbedUrl,
  isImageUrl,
  looksLikeMarkdown,
  parseMarkdown,
  serializeEmbed,
  serializeImage,
} from '../core/markdown';
import { fileToImage, imageFilesFromClipboard } from '../core/media';

const VECTOR_META: { type: VectorType; label: string; icon: LucideIcon }[] = [
  { type: 'preserve', label: 'preserve', icon: Lock },
  { type: 'objection', label: 'objection', icon: CircleSlash },
  { type: 'question', label: 'question', icon: HelpCircle },
  { type: 'alternative', label: 'alternative', icon: GitBranch },
  { type: 'reference', label: 'reference', icon: Link2 },
  { type: 'thought', label: 'thought', icon: Diamond },
];

/** Split text into sentences, keeping the trailing punctuation attached. */
function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Indices of loved sentences, taken from preserve vectors whose excerpt is `idx|text`. */
function lovedIndices(vectors: Vector[]): Set<number> {
  const loved = new Set<number>();
  for (const v of vectors) {
    if (v.type !== 'preserve' || !v.excerpt) continue;
    const m = /^(\d+)\|/.exec(v.excerpt);
    if (m) loved.add(Number(m[1]));
  }
  return loved;
}

function renderParagraphText(
  text: string,
  block: Block,
  vectors: Vector[],
  attachVector: (type: VectorType, targetBlockId: BlockId, content: string, source?: { kind: 'url' | 'file'; value: string; title?: string }, excerpt?: string) => void,
  removeVector: (vectorId: string) => void,
): React.ReactNode[] {
  const loved = lovedIndices(vectors);

  const toggleLove = (idx: number, sentence: string) => {
    const existing = vectors.find(
      (v) => v.type === 'preserve' && v.excerpt === `${idx}|${sentence}`,
    );
    if (existing) {
      removeVector(existing.id);
    } else {
      attachVector('preserve', block.id, sentence, undefined, `${idx}|${sentence}`);
    }
  };

  const nodes: React.ReactNode[] = [];
  let sentenceIdx = 0;
  for (const part of text.split(/(\[[^\]]*\](?!\())/)) {
    if (!part) continue;
    if (part.startsWith('[') && part.endsWith(']') && part.length > 2) {
      nodes.push(
        <span
          key={`gap-${sentenceIdx}`}
          className="gap"
          title="gap — click to fill"
          onClick={() => {
            attachVector('question', block.id, `fill gap: ${part.slice(1, -1)}`);
          }}
        >
          {part.slice(1, -1)}
        </span>,
      );
      continue;
    }
    for (const sentence of splitSentences(part)) {
      const isLoved = loved.has(sentenceIdx);
      nodes.push(
        <span
          key={`s-${sentenceIdx}`}
          className={`sentence ${isLoved ? 'sentence--loved' : ''}`}
          onClick={() => toggleLove(sentenceIdx, sentence)}
          title={isLoved ? 'loved — click to unhighlight' : 'sentence — click to love/highlight'}
        >
          {renderInline(sentence)}
        </span>,
      );
      sentenceIdx += 1;
    }
    nodes.push(' ');
  }
  return nodes;
}

type InsertKind =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bullet'
  | 'numbered'
  | 'quote'
  | 'code'
  | 'divider'
  | 'math'
  | 'chart'
  | 'chart-finance'
  | 'chart-pie'
  | 'image'
  | 'embed'
  | 'table';

interface InsertItem {
  kind: InsertKind;
  type: BlockType;
  label: string;
  icon: LucideIcon;
  hint: string;
  keywords: string;
  template: string;
}

const INSERT_ITEMS: InsertItem[] = [
  { kind: 'paragraph', type: 'paragraph', label: 'Text', icon: Type, hint: '', keywords: 'text paragraph body', template: '' },
  { kind: 'h1', type: 'h1', label: 'Heading 1', icon: Heading1, hint: '# ', keywords: 'heading title h1', template: '' },
  { kind: 'h2', type: 'h2', label: 'Heading 2', icon: Heading2, hint: '## ', keywords: 'heading subtitle h2', template: '' },
  { kind: 'h3', type: 'h3', label: 'Heading 3', icon: Heading3, hint: '### ', keywords: 'heading h3', template: '' },
  { kind: 'bullet', type: 'bullet', label: 'Bulleted list', icon: List, hint: '- ', keywords: 'list bullet unordered', template: '' },
  { kind: 'numbered', type: 'numbered', label: 'Numbered list', icon: ListOrdered, hint: '1. ', keywords: 'list numbered ordered', template: '' },
  { kind: 'quote', type: 'quote', label: 'Quote', icon: Quote, hint: '> ', keywords: 'quote blockquote citation', template: '' },
  { kind: 'code', type: 'code', label: 'Code', icon: Code, hint: '```', keywords: 'code snippet monospace', template: '' },
  { kind: 'divider', type: 'divider', label: 'Divider', icon: Minus, hint: '---', keywords: 'divider rule line separator', template: '' },
  { kind: 'math', type: 'math', label: 'Math (LaTeX)', icon: Sigma, hint: '$$', keywords: 'math latex equation formula katex sigma', template: '' },
  { kind: 'chart', type: 'chart', label: 'Chart', icon: LineChart, hint: 'line', keywords: 'chart line graph plot data area bar csv', template: CHART_LINE_TEMPLATE },
  { kind: 'chart-finance', type: 'chart', label: 'Financial chart', icon: CandlestickChart, hint: 'candles', keywords: 'finance financial stock candlestick ohlc candles trading market', template: CHART_FINANCE_TEMPLATE },
  { kind: 'chart-pie', type: 'chart', label: 'Pie chart', icon: PieChart, hint: 'share', keywords: 'pie donut share allocation chart', template: CHART_PIE_TEMPLATE },
  { kind: 'image', type: 'image', label: 'Image', icon: ImageIcon, hint: 'upload', keywords: 'image photo picture upload file media', template: serializeImage({}) },
  { kind: 'embed', type: 'embed', label: 'Tweet / link', icon: AtSign, hint: 'embed', keywords: 'tweet twitter x youtube video embed link bookmark preview', template: '' },
  { kind: 'table', type: 'table', label: 'Table', icon: Table2, hint: 'markdown', keywords: 'table grid rows columns data markdown', template: TABLE_TEMPLATE },
];

const TYPE_MENU_ITEMS = INSERT_ITEMS;

const SLASH_TYPES = new Set<BlockType>(['paragraph', 'h1', 'h2', 'h3', 'quote', 'bullet', 'numbered']);

function filterInsertItems(query: string): InsertItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return INSERT_ITEMS;
  const tokens = q.split(/\s+/);
  return INSERT_ITEMS.filter((it) => {
    const hay = `${it.label} ${it.keywords} ${it.hint}`.toLowerCase();
    return tokens.every((t) => hay.includes(t));
  });
}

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
  math: '∑',
  chart: '∿',
  image: '▣',
  embed: '@',
  table: '⊞',
};

const PLACEHOLDER: Record<BlockType, string> = {
  paragraph: 'Write… or type / for math, charts, images, embeds',
  h1: 'Heading 1',
  h2: 'Heading 2',
  h3: 'Heading 3',
  quote: 'Quote',
  code: 'Code',
  bullet: 'List item',
  numbered: 'List item',
  divider: '',
  math: 'E = mc^2',
  chart: 'chart JSON or CSV…',
  image: '',
  embed: 'https://x.com/… or https://youtube.com/…',
  table: '| column | column |',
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

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function InsertMenuItems({
  items = INSERT_ITEMS,
  activeType,
  activeIndex,
  onPick,
}: {
  items?: InsertItem[];
  activeType?: BlockType;
  activeIndex?: number;
  onPick: (item: InsertItem) => void;
}) {
  return (
    <>
      {items.map((item, i) => {
        const Icon = item.icon;
        return (
          <button
            key={item.kind}
            className={`type-menu-item ${activeType === item.type || activeIndex === i ? 'active' : ''}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              onPick(item);
            }}
          >
            <Icon size={14} strokeWidth={1.75} />
            <span>{item.label}</span>
            <span className="hint">{item.hint}</span>
          </button>
        );
      })}
    </>
  );
}

export function Document() {
  const chat = useActiveChat();
  const ui = useUI();
  const {
    selectBlock,
    replaceBlock,
    replaceBlockWith,
    insertBlock,
    insertBlocks,
    convertBlock,
    deleteBlock,
    attachVector,
    removeVector,
    renameActiveChat,
    undo,
    createVersion,
    restoreVersion,
    getVersions,
  } = useStoreActions();

  const [title, setTitle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [typeMenuFor, setTypeMenuFor] = useState<string | null>(null);
  const [insertMenuFor, setInsertMenuFor] = useState<string | 'header' | null>(null);
  const [slash, setSlash] = useState<{ blockId: string; index: number } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [sel, setSel] = useState<SelState | null>(null);
  const [vectorDraft, setVectorDraft] = useState<{
    type: VectorType;
    content: string;
    url: string;
  } | null>(null);
  const [annotationMenu, setAnnotationMenu] = useState<{
    blockId: string;
    text: string;
    x: number;
    y: number;
  } | null>(null);
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [versions, setVersions] = useState<VersionSnapshot[]>([]);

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
    setInsertMenuFor(null);
    setSlash(null);
    setSel(null);
    setVectorDraft(null);
    setDragOver(false);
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

  // Focus + caret position when entering edit mode or when the block type
  // changes mid-edit (e.g. typing "# " or "$$" swaps the rendering branch).
  const editingType = editingId
    ? normalizeBlockType(chat?.blocks.find((b) => b.id === editingId)?.type ?? 'paragraph')
    : null;
  useEffect(() => {
    if (editingId && editRef.current) {
      const el = editRef.current;
      el.focus();
      const pos = caretRef.current === 'start' ? 0 : el.value.length;
      el.setSelectionRange(pos, pos);
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    }
  }, [editingId, editingType]);

  // Ctrl/Cmd+Z outside an active input walks the document history back.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (e.key.toLowerCase() !== 'z') return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, [contenteditable="true"]')) return;
      e.preventDefault();
      undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo]);

  // Dismiss floating menus on outside click
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (toolbarRef.current && toolbarRef.current.contains(t)) return;
      setSel((cur) => (cur ? null : cur));
      setVectorDraft((cur) => (cur ? null : cur));
      if (typeMenuFor || insertMenuFor) {
        const el = e.target as Element;
        const inside = el.closest?.('.type-menu, .gutter-btn, .doc-insert-wrap');
        if (!inside) {
          setTypeMenuFor(null);
          setInsertMenuFor(null);
        }
      }
      setAnnotationMenu((cur) => (cur ? null : cur));
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [typeMenuFor, insertMenuFor]);

  // Open the annotation menu when text is selected in a block view.
  // This is the primary way to attach a vector/intervention to a passage.
  useEffect(() => {
    const onUp = (e: MouseEvent) => {
      if (!chat) return;
      const t = e.target as Node;
      if (t instanceof Element && t.closest('.vector-annotation-menu')) return;
      const selection = window.getSelection();
      const text = selection?.toString() ?? '';
      if (!selection || selection.rangeCount === 0 || !text.trim()) {
        setAnnotationMenu(null);
        return;
      }
      const anchor = selection.anchorNode;
      if (!anchor) return;
      const anchorEl = anchor.nodeType === Node.TEXT_NODE ? anchor.parentElement : (anchor as Element);
      if (!anchorEl) return;
      const blockEl = anchorEl.closest('.doc-block .blk-view');
      if (!blockEl) {
        setAnnotationMenu(null);
        return;
      }
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      const block = chat.blocks.find((b) => {
        const el = document.querySelector(`[data-block-id="${b.id}"]`);
        return el && el.contains(blockEl);
      });
      if (!block) {
        setAnnotationMenu(null);
        return;
      }
      setSel(null);
      setVectorDraft(null);
      setAnnotationMenu({
        blockId: block.id,
        text,
        x: rect.left,
        y: rect.bottom + 8,
      });
    };
    document.addEventListener('mouseup', onUp);
    return () => document.removeEventListener('mouseup', onUp);
  }, [chat]);

  if (!chat) return null;

  const words = chat.blocks.reduce((n, b) => {
    if (!b.text) return n;
    if (normalizeBlockType(b.type) === 'image' || normalizeBlockType(b.type) === 'embed') return n;
    return n + b.text.trim().split(/\s+/).filter(Boolean).length;
  }, 0);
  const chars = chat.blocks.reduce((n, b) => {
    const t = normalizeBlockType(b.type);
    if (t === 'image' || t === 'embed') return n;
    return n + (b.text?.length ?? 0);
  }, 0);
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
    setInsertMenuFor(null);
    setSlash(null);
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
    setSlash(null);
    if (editText !== block.text) replaceBlock(block.id, editText);
    setEditingId(null);
  };

  const applyInsertItem = (block: Block, item: InsertItem) => {
    setSlash(null);
    setTypeMenuFor(null);
    setInsertMenuFor(null);
    skipBlurRef.current = block.id;

    if (item.type === 'chart') {
      skipBlurRef.current = null;
      convertBlock(block.id, 'chart', item.template);
      setEditText('');
      setEditingId(null);
      return;
    }
    if (item.type === 'divider') {
      skipBlurRef.current = null;
      convertBlock(block.id, 'divider', '');
      const nb = insertBlock('', 'paragraph', block.id);
      caretRef.current = 'start';
      setEditText('');
      setEditingId(nb.id);
      return;
    }
    if (item.type === 'image') {
      skipBlurRef.current = null;
      convertBlock(block.id, 'image', serializeImage({}));
      setEditText('');
      setEditingId(block.id);
      return;
    }
    const text = item.template;
    convertBlock(block.id, item.type, text);
    setEditText(text);
    caretRef.current = text ? 'end' : 'start';
    setEditingId(block.id);
  };

  const applyTypeItem = (block: Block, item: InsertItem) => {
    setTypeMenuFor(null);
    setInsertMenuFor(null);
    setSlash(null);
    const current = normalizeBlockType(block.type);
    skipBlurRef.current = block.id;

    if (item.type === 'divider') {
      if (current !== 'divider') {
        convertBlock(block.id, 'divider', '');
        setEditingId(null);
        setEditText('');
      }
      return;
    }

    let nextText: string;
    if (current === item.type) {
      nextText = block.text;
    } else if (item.type === 'chart') {
      nextText = item.template;
    } else if (item.type === 'image') {
      nextText = serializeImage({});
    } else if (item.type === 'table') {
      nextText = TABLE_TEMPLATE;
    } else if (item.type === 'math' || item.type === 'embed') {
      nextText = '';
    } else {
      nextText = block.text;
    }

    if (item.type === 'chart') {
      skipBlurRef.current = null;
      convertBlock(block.id, 'chart', nextText);
      setEditText('');
      setEditingId(null);
      return;
    }

    skipBlurRef.current = null;
    convertBlock(block.id, item.type, nextText);
    setEditText(nextText);
    caretRef.current = 'end';
    setEditingId(block.id);
  };

  const insertItemAt = (item: InsertItem, at?: BlockId | null) => {
    setTypeMenuFor(null);
    setInsertMenuFor(null);
    setSlash(null);
    if (item.type === 'divider') {
      const [div, para] = insertBlocks(
        [
          { type: 'divider', text: '' },
          { type: 'paragraph', text: '' },
        ],
        at,
      );
      if (div && para) {
        selectBlock(para.id);
        caretRef.current = 'start';
        setEditText('');
        setEditingId(para.id);
      }
      return;
    }
    const [nb] = insertBlocks([{ type: item.type, text: item.template }], at);
    if (!nb) return;
    selectBlock(nb.id);
    if (item.type === 'chart') {
      setEditingId(null);
      setEditText('');
      return;
    }
    caretRef.current = item.template ? 'end' : 'start';
    setEditText(item.template);
    setEditingId(nb.id);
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
        setSlash(null);
        convertBlock(block.id, map[m[1]], '');
        setEditText('');
        return;
      }
      if (val === '```') {
        setSlash(null);
        convertBlock(block.id, 'code', '');
        setEditText('');
        return;
      }
      if (val === '$$') {
        setSlash(null);
        convertBlock(block.id, 'math', '');
        setEditText('');
        return;
      }
      if (val === '---') {
        setSlash(null);
        skipBlurRef.current = block.id;
        convertBlock(block.id, 'divider', '');
        const nb = insertBlock('', 'paragraph', block.id);
        caretRef.current = 'start';
        setEditText('');
        setEditingId(nb.id);
        return;
      }
    }

    if (SLASH_TYPES.has(type)) {
      if (val.startsWith('/') && !val.includes('\n') && val.length <= 36) {
        setSlash({ blockId: block.id, index: 0 });
      } else if (slash?.blockId === block.id) {
        setSlash(null);
      }
    } else if (slash?.blockId === block.id) {
      setSlash(null);
    }
    setEditText(val);
  };

  const handleEditKeyDown = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    block: Block,
  ) => {
    const type = normalizeBlockType(block.type);
    const slashActive = !!slash && slash.blockId === block.id && editingId === block.id;
    const slashItems = slashActive ? filterInsertItems(editText.replace(/^\//, '')) : [];

    if (slashActive && slashItems.length > 0) {
      const active = clamp(slash!.index, 0, slashItems.length - 1);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlash({ blockId: block.id, index: (active + 1) % slashItems.length });
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlash({
          blockId: block.id,
          index: (active - 1 + slashItems.length) % slashItems.length,
        });
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        applyInsertItem(block, slashItems[active]);
        return;
      }
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      if (slashActive) {
        skipBlurRef.current = block.id;
        setSlash(null);
        setEditText(block.text);
        setEditingId(null);
        return;
      }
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
        setInsertMenuFor(null);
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
      setInsertMenuFor(null);
      return;
    }

    if (e.key === 'Backspace' && editText === '' && chat.blocks.length > 1) {
      e.preventDefault();
      skipBlurRef.current = block.id;
      const idx = chat.blocks.findIndex((b) => b.id === block.id);
      const prev = chat.blocks[idx - 1];
      deleteBlock(block.id);
      if (prev) {
        const prevType = normalizeBlockType(prev.type);
        if (prevType === 'divider') {
          setEditingId(null);
        } else {
          caretRef.current = 'end';
          setEditText(prev.text);
          setEditingId(prev.id);
        }
      } else {
        setEditingId(null);
      }
    }
  };

  const addImageDrafts = async (
    files: File[],
    replaceBlockId?: BlockId | null,
    at?: BlockId | null,
  ) => {
    const loaded = await Promise.all(
      files.map(async (f) => {
        try {
          const img = await fileToImage(f);
          return { type: 'image' as BlockType, text: serializeImage({ src: img.src, alt: img.alt }) };
        } catch {
          return null;
        }
      }),
    );
    const drafts = loaded.filter((d): d is { type: BlockType; text: string } => !!d);
    if (!drafts.length) return;
    if (replaceBlockId) {
      replaceBlockWith(replaceBlockId, drafts);
    } else {
      const blocks = insertBlocks(drafts, at ?? null);
      const first = blocks[0];
      if (first) selectBlock(first.id);
    }
  };

  const handleTextareaPaste = (
    e: React.ClipboardEvent<HTMLTextAreaElement>,
    block: Block,
  ) => {
    const cd = e.clipboardData;
    const files = imageFilesFromClipboard(cd);
    if (files.length) {
      e.preventDefault();
      skipBlurRef.current = block.id;
      const empty = editText.trim() === '';
      setSlash(null);
      setEditingId(null);
      setEditText('');
      if (empty) {
        void addImageDrafts(files, block.id, null);
      } else {
        if (editText !== block.text) replaceBlock(block.id, editText);
        void addImageDrafts(files, null, block.id);
      }
      return;
    }

    const text = cd.getData('text/plain');
    if (!text) return;
    const trimmed = text.trim();
    const type = normalizeBlockType(block.type);
    const selStart = e.currentTarget.selectionStart ?? editText.length;
    const selEnd = e.currentTarget.selectionEnd ?? editText.length;
    const before = editText.slice(0, selStart);
    const after = editText.slice(selEnd);
    const wholeBlockEmpty = editText.trim() === '';
    const singleUrl = isBareUrl(trimmed) && !trimmed.includes('\n');
    const embedUrl = singleUrl && isEmbedUrl(trimmed);
    const imageUrl = singleUrl && isImageUrl(trimmed);
    if (!looksLikeMarkdown(text) && !embedUrl && !imageUrl) return;

    e.preventDefault();
    skipBlurRef.current = block.id;
    setSlash(null);
    setTypeMenuFor(null);

    if (singleUrl && (embedUrl || imageUrl || (wholeBlockEmpty && !before.trim() && !after.trim()))) {
      const draft = imageUrl
        ? { type: 'image' as BlockType, text: serializeImage({ src: trimmed }) }
        : { type: 'embed' as BlockType, text: serializeEmbed(trimmed) };
      if (wholeBlockEmpty && !before.trim() && !after.trim()) {
        replaceBlock(block.id, draft.text, draft.type);
      } else {
        if (editText !== block.text) replaceBlock(block.id, editText);
        insertBlocks([draft], block.id);
      }
      setEditingId(null);
      setEditText('');
      return;
    }

    const parsed = parseMarkdown(text);
    const drafts: { type: BlockType; text: string }[] = [];
    const beforeTrim = before.replace(/\s+$/, '');
    const afterTrim = after.replace(/^\s+/, '');
    if (before.trim()) {
      drafts.push({ type: type === 'paragraph' ? 'paragraph' : type, text: beforeTrim });
    }
    drafts.push(...parsed);
    if (after.trim()) drafts.push({ type: 'paragraph', text: afterTrim });
    replaceBlockWith(block.id, drafts);
    setEditingId(null);
    setEditText('');
  };

  const handleDocPaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('textarea, input, [contenteditable="true"]')) return;
    const cd = e.clipboardData;
    const at = ui.selectedBlockId ?? chat.blocks[chat.blocks.length - 1]?.id ?? null;
    const files = imageFilesFromClipboard(cd);
    if (files.length) {
      e.preventDefault();
      void addImageDrafts(files, null, at);
      return;
    }
    const text = cd.getData('text/plain');
    if (!text.trim()) return;
    const trimmed = text.trim();
    const singleUrl = isBareUrl(trimmed) && !trimmed.includes('\n');
    if (!singleUrl && !looksLikeMarkdown(text)) return;
    e.preventDefault();
    let drafts: { type: BlockType; text: string }[];
    if (singleUrl) {
      if (isImageUrl(trimmed)) drafts = [{ type: 'image', text: serializeImage({ src: trimmed }) }];
      else drafts = [{ type: 'embed', text: serializeEmbed(trimmed) }];
    } else {
      drafts = parseMarkdown(text);
    }
    const inserted = insertBlocks(drafts, at);
    if (inserted[0]) selectBlock(inserted[0].id);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
    if (!files.length) {
      setDragOver(false);
      return;
    }
    e.preventDefault();
    setDragOver(false);
    const at = ui.selectedBlockId ?? chat.blocks[chat.blocks.length - 1]?.id ?? null;
    void addImageDrafts(files, null, at);
  };

  const captureViewSelection = (
    e: React.MouseEvent<HTMLDivElement>,
    block: Block,
  ) => {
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
    selectBlock(block.id);
    if (editingId === block.id) {
      setSel({ blockId: block.id, excerpt: text, x, y, y2, inEdit: true });
      setVectorDraft(null);
      setAnnotationMenu(null);
      return;
    }
    setSel(null);
    setVectorDraft(null);
    setAnnotationMenu({
      blockId: block.id,
      text,
      x: rect.left,
      y: rect.bottom + 8,
    });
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
    const blockVectors = getVectorsForBlock(chat, block.id);
    switch (type) {
      case 'h1':
        return <h1 className="blk blk-h1">{renderInline(text)}</h1>;
      case 'h2':
        return <h2 className="blk blk-h2">{renderInline(text)}</h2>;
      case 'h3':
        return <h3 className="blk blk-h3">{renderInline(text)}</h3>;
      case 'quote':
        return <blockquote className="blk blk-quote">{renderInline(text)}</blockquote>;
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
            <span className="blk-list-text">{renderInline(text)}</span>
          </div>
        );
      case 'numbered':
        return (
          <div className="blk blk-list">
            <span className="blk-marker">{num ?? 1}.</span>
            <span className="blk-list-text">{renderInline(text)}</span>
          </div>
        );
      case 'divider':
        return <hr className="blk-divider" />;
      case 'math':
        return <MathView tex={text} />;
      case 'chart':
        return (
          <ChartBlock
            text={text}
            onEdit={() => startEdit(block)}
            onTypeChange={(t: ChartType) => replaceBlock(block.id, switchChartType(block.text, t))}
          />
        );
      case 'image':
        return <ImageView text={text} />;
      case 'embed':
        return <EmbedView text={text} />;
      case 'table':
        return <TableView text={text} />;
      default:
        return (
          <p className="blk blk-p" style={{ display: 'inline-block', width: '100%' }}>
            {renderParagraphText(text, block, blockVectors, attachVector, removeVector)}
          </p>
        );
    }
  };

  const renderBlockEditor = (block: Block, type: BlockType) => {
    const textarea = (
      <textarea
        ref={editRef}
        className={`blk-textarea blk-t-${type}`}
        value={editText}
        placeholder={PLACEHOLDER[type]}
        spellCheck={type !== 'code' && type !== 'math' && type !== 'chart' && type !== 'table'}
        rows={1}
        onChange={(e) => handleEditChange(e, block)}
        onKeyDown={(e) => handleEditKeyDown(e, block)}
        onBlur={() => blurEdit(block)}
        onPaste={(e) => handleTextareaPaste(e, block)}
        onSelect={(e) => captureEditSelection(e.currentTarget, block)}
        onMouseUp={(e) => captureEditSelection(e.currentTarget, block)}
      />
    );

    if (type === 'image') {
      return (
        <ImageEditor
          text={block.text}
          onChange={(next) => replaceBlock(block.id, next)}
          onClose={() => {
            skipBlurRef.current = block.id;
            setEditingId(null);
            setEditText('');
          }}
        />
      );
    }

    if (type === 'math') {
      return (
        <>
          {textarea}
          <div className="math-live" onMouseDown={(e) => e.preventDefault()}>
            <MathView tex={editText} />
          </div>
        </>
      );
    }

    if (type === 'chart') {
      const parsed = parseChart(editText);
      return (
        <>
          {textarea}
          <div
            className="chart-live"
            data-no-sel
            onMouseDown={(e) => e.preventDefault()}
          >
            {parsed.spec ? (
              <ChartView spec={parsed.spec} />
            ) : (
              <div className="chart-live-err">{parsed.error}</div>
            )}
          </div>
        </>
      );
    }

    if (type === 'table') {
      return (
        <>
          {textarea}
          <div className="table-live" onMouseDown={(e) => e.preventDefault()}>
            <TableView text={editText} />
          </div>
        </>
      );
    }

    if (type === 'bullet' || type === 'numbered') {
      return (
        <div className="blk-list-edit">
          <span className="blk-marker">
            {type === 'bullet' ? '•' : `${listNumbers[block.id] ?? 1}.`}
          </span>
          {textarea}
        </div>
      );
    }

    return textarea;
  };

  return (
    <div
      className={`document-scroll ${dragOver ? 'is-dragging' : ''}`}
      onPaste={handleDocPaste}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer?.types ?? []).includes('Files')) {
          e.preventDefault();
          setDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false);
      }}
      onDrop={handleDrop}
    >
      {dragOver && <div className="doc-drop">drop image to insert</div>}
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
            <div className="doc-meta-actions">
              <div className="doc-insert-wrap" data-no-sel>
                <button
                  className={`doc-action ${insertMenuFor === 'header' ? 'is-open' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setTypeMenuFor(null);
                    setSel(null);
                    setInsertMenuFor(insertMenuFor === 'header' ? null : 'header');
                  }}
                  title="Insert block"
                >
                  <Plus size={12} strokeWidth={1.8} />
                  <span>insert</span>
                </button>
                {insertMenuFor === 'header' && (
                  <div
                    className="type-menu insert-menu header-insert-menu"
                    data-no-sel
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="type-menu-label">insert block</div>
                    <InsertMenuItems
                      items={INSERT_ITEMS}
                      onPick={(item) =>
                        insertItemAt(item, ui.selectedBlockId ?? chat.blocks[chat.blocks.length - 1]?.id ?? null)
                      }
                    />
                  </div>
                )}
              </div>
              <button className="doc-action" onClick={handleExport} title="Export markdown">
                <FileDown size={12} strokeWidth={1.75} />
                <span>export .md</span>
              </button>
              <button
                className="doc-action"
                onClick={() => {
                  setVersions(getVersions());
                  setVersionHistoryOpen(true);
                }}
                title="Version history"
              >
                <RefreshCw size={12} strokeWidth={1.75} />
                <span>versions</span>
              </button>
            </div>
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
                write directly, paste markdown — or type / for math, charts, images and embeds
              </span>
            </button>
          )}

          {chat.blocks.map((block) => {
            const type = normalizeBlockType(block.type);
            const blockVectors = getVectorsForBlock(chat, block.id);
            const isEditing = editingId === block.id;
            const isSelected = ui.selectedBlockId === block.id;
            const slashActive = isEditing && slash?.blockId === block.id;
            const slashItems = slashActive ? filterInsertItems(editText.replace(/^\//, '')) : [];
            const slashIndex = slashItems.length
              ? clamp(slash!.index, 0, slashItems.length - 1)
              : 0;

            return (
              <div
                key={block.id}
                data-block-id={block.id}
                className={`doc-block ${isSelected ? 'is-selected' : ''} ${
                  isEditing ? 'is-editing' : ''
                } type-${type} ${blockVectors.length > 0 ? 'has-vectors' : ''}`}
                onClick={(e) => {
                  const target = e.target as HTMLElement;
                  if (target.closest('[data-no-sel]')) return;
                  if (target.closest('.type-menu')) return;
                  if (target.closest('.vector-marker')) return;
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
                      setInsertMenuFor(null);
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
                      setTypeMenuFor(null);
                      setSel(null);
                      setInsertMenuFor(insertMenuFor === block.id ? null : block.id);
                    }}
                  >
                    <Plus size={12} strokeWidth={1.75} />
                  </button>
                </div>

                {isEditing ? (
                  renderBlockEditor(block, type)
                ) : (
                  <div className="blk-view">{renderBlockView(block, type, listNumbers[block.id])}</div>
                )}

                {blockVectors.length > 0 && (
                  <VectorMarker vectors={blockVectors} />
                )}

                {slashActive && slashItems.length > 0 && (
                  <div
                    className="type-menu slash-menu"
                    data-no-sel
                    onMouseDown={(e) => e.preventDefault()}
                  >
                    <div className="type-menu-label">
                      blocks {editText.length > 1 ? `· ${editText.slice(1)}` : ''}
                    </div>
                    <InsertMenuItems
                      items={slashItems}
                      activeIndex={slashIndex}
                      onPick={(item) => applyInsertItem(block, item)}
                    />
                  </div>
                )}

                {typeMenuFor === block.id && (
                  <div className="type-menu" data-no-sel onClick={(e) => e.stopPropagation()}>
                    <div className="type-menu-label">turn into</div>
                    <InsertMenuItems
                      items={TYPE_MENU_ITEMS}
                      activeType={type}
                      onPick={(item) => applyTypeItem(block, item)}
                    />
                  </div>
                )}

                {insertMenuFor === block.id && (
                  <div className="type-menu insert-menu" data-no-sel onClick={(e) => e.stopPropagation()}>
                    <div className="type-menu-label">insert below</div>
                    <InsertMenuItems
                      items={INSERT_ITEMS}
                      onPick={(item) => insertItemAt(item, block.id)}
                    />
                  </div>
                )}

              </div>
            );
          })}
        </div>
      </div>
      {annotationMenu && (
        <VectorAnnotationMenu
          blockId={annotationMenu.blockId}
          text={annotationMenu.text}
          x={annotationMenu.x}
          y={annotationMenu.y}
          onClose={() => setAnnotationMenu(null)}
        />
      )}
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

      {/* Version history modal */}
      {versionHistoryOpen && (
        <div className="version-modal-overlay" onClick={() => setVersionHistoryOpen(false)}>
          <div className="version-modal-panel" onClick={(e) => e.stopPropagation()}>
            <div className="version-modal-head">
              <span className="version-modal-title">version history</span>
              <button
                className="version-modal-close"
                onClick={() => setVersionHistoryOpen(false)}
                title="Close"
              >
                <X size={12} strokeWidth={1.6} />
              </button>
            </div>
            <div className="version-modal-list">
              {versions.length === 0 ? (
                <div className="version-modal-empty">no saved versions</div>
              ) : (
                versions.map((v) => (
                  <div
                    key={v.id}
                    className="version-item"
                    onClick={() => {
                      restoreVersion(v.id);
                      setVersionHistoryOpen(false);
                    }}
                  >
                    <div className="version-item-meta">
                      <span className="version-item-label">{v.label}</span>
                      <span className="version-item-version">v{v.version}</span>
                    </div>
                    <div className="version-item-time">
                      {new Date(v.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="version-modal-foot">
              <button
                className="version-modal-btn"
                onClick={() => {
                  createVersion('manual save');
                  setVersions(getVersions());
                }}
              >
                <RotateCcw size={12} strokeWidth={1.6} />
                <span>save snapshot</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
