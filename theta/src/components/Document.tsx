import { useState, useEffect, useRef } from 'react';
import {
  useStoreActions,
  useActiveChat,
  useUI,
} from '../core/store';
import {
  getVectorsForBlock,
  blocksToMarkdown,
} from '../core/ops';
import {
  Edit2,
  Trash2,
  Link as LinkIcon,
  Plus,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListOrdered,
  Quote,
  Code,
  Bold,
  Italic,
  FileText,
  Save,
  RotateCw,
} from 'lucide-react';

const VECTOR_ICONS: Record<string, React.ElementType> = {
  preserve: Save,
  objection: RotateCw,
  question: Plus,
  alternative: RotateCw,
  reference: LinkIcon,
  thought: Plus,
};

const VECTOR_LABELS: Record<string, string> = {
  preserve: 'preserve',
  objection: 'objection',
  question: 'question',
  alternative: 'alternative',
  reference: 'reference',
  thought: 'thought',
};

export function Document() {
  const chat = useActiveChat();
  const ui = useUI();
  const {
    selectBlock,
    replaceBlock,
    deleteBlock,
    attachVector,
    removeVector,
  } = useStoreActions();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [formatMenu, setFormatMenu] = useState<string | null>(null);
  const [vectorMenu, setVectorMenu] = useState<{ blockId: string; x: number; y: number } | null>(null);
  const vectorMenuRef = useRef<HTMLDivElement>(null);

  if (!chat) return null;

  const handleExport = () => {
    const md = blocksToMarkdown(chat);
    const blob = new Blob([md], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${chat.title.replace(/\s+/g, '_')}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (vectorMenuRef.current && !vectorMenuRef.current.contains(e.target as Node)) {
        setVectorMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [vectorMenu]);

  const handleSelection = (e: MouseEvent, blockId: string) => {
    const sel = window.getSelection();
    if (!sel || sel.toString().trim().length === 0) return;
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    setVectorMenu({ blockId, x: rect.left, y: rect.top - 160 });
  };

  return (
    <div className="document-pane">
      <header className="document-header">
        <div className="document-title">
          <div className="document-title-dot" />
          <span className="document-title-text">Working document</span>
        </div>
        <button
          onClick={handleExport}
          className="btn-icon"
          title="Export markdown"
        >
          <FileText className="h-4 w-4" />
        </button>
      </header>

      <div className="document-scroll">
        {chat.blocks.length === 0 && (
          <div className="document-empty">
            Start writing. Select text and attach a vector to direct how theta works with it.
          </div>
        )}
        {chat.blocks.map((block) => {
          const vectors = getVectorsForBlock(chat, block.id);
          const isSelected = ui.selectedBlockId === block.id;
          const isEditing = editingId === block.id;
          const showVectorMenu = vectorMenu?.blockId === block.id;

          return (
            <div
              key={block.id}
              className={`block ${
                isSelected ? 'selected' : ''
              } ${vectors.some((v) => v.type === 'preserve') ? 'preserved' : ''}`}
              onClick={(e) => {
                setEditingId(null);
                setFormatMenu(null);
                setVectorMenu(null);
                selectBlock(block.id);
              }}
              onMouseUp={(e) => handleSelection(e, block.id)}
              onDoubleClick={() => {
                setEditingId(block.id);
                setEditText(block.text);
                setFormatMenu(null);
                setVectorMenu(null);
              }}
            >
              {isEditing ? (
                <div className="flex gap-2">
                  <input
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    onBlur={() => {
                      replaceBlock(block.id, editText);
                      setEditingId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        replaceBlock(block.id, editText);
                        setEditingId(null);
                      }
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 border border-[#333] rounded bg-[#050505] text-[#fafafa] text-sm focus:outline-none focus:border-[#fafafa]"
                    autoFocus
                  />
                  <button
                    onClick={() => setEditingId(null)}
                    className="p-1 text-[#666] hover:text-[#fafafa]"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="relative group">
                    <div className="block-text">{block.text || ''}</div>
                    {block.text && vectors.some((v) => v.type === 'preserve') && (
                      <span className="preserve-badge">preserved</span>
                    )}
                    {formatMenu === block.id && (
                      <div className="absolute -top-10 right-0 z-20 bg-[#050505] border border-[#333] rounded p-2 shadow-[0_20px_40px_-10px_rgba(0,0,0,0.7)]">
                        <button
                          onClick={() => { setFormatMenu(null); replaceBlock(block.id, `# ${block.text}`); }}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#111] rounded w-full text-left"
                        >
                          <Heading1 className="h-3 w-3 mr-1" /> Heading 1
                        </button>
                        <button
                          onClick={() => { setFormatMenu(null); replaceBlock(block.id, `## ${block.text}`); }}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#111] rounded w-full text-left"
                        >
                          <Heading2 className="h-3 w-3 mr-1" /> Heading 2
                        </button>
                        <button
                          onClick={() => { setFormatMenu(null); }}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#111] rounded w-full text-left"
                        >
                          <Heading3 className="h-3 w-3 mr-1" /> Heading 3
                        </button>
                        <div className="h-[1px] bg-[#1a1a1a] my-1.5" />
                        <button
                          onClick={() => { setFormatMenu(null); }}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#111] rounded w-full text-left"
                        >
                          <List className="h-3 w-3 mr-1" /> Bullet list
                        </button>
                        <button
                          onClick={() => { setFormatMenu(null); }}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#111] rounded w-full text-left"
                        >
                          <ListOrdered className="h-3 w-3 mr-1" /> Numbered list
                        </button>
                        <button
                          onClick={() => { setFormatMenu(null); }}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#111] rounded w-full text-left"
                        >
                          <Quote className="h-3 w-3 mr-1" /> Quote
                        </button>
                        <button
                          onClick={() => { setFormatMenu(null); }}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#111] rounded w-full text-left"
                        >
                          <Code className="h-3 w-3 mr-1" /> Code block
                        </button>
                        <div className="h-[1px] bg-[#1a1a1a] my-1.5" />
                        <button
                          onClick={() => { setFormatMenu(null); }}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#111] rounded w-full text-left"
                        >
                          <Bold className="h-3 w-3 mr-1" /> Bold
                        </button>
                        <button
                          onClick={() => { setFormatMenu(null); }}
                          className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#111] rounded w-full text-left"
                        >
                          <Italic className="h-3 w-3 mr-1" /> Italic
                        </button>
                      </div>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setFormatMenu(formatMenu === block.id ? null : block.id);
                        setVectorMenu(null);
                      }}
                      className="absolute -right-8 top-1 opacity-0 group-hover:opacity-100 p-1 text-[#666] hover:text-[#fafafa] transition-opacity"
                      title="Format"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <div className="flex items-start gap-2">
                    <span className="text-[10px] text-[#666]/50 mt-0.5 self-start">
                      {block.type === 'heading' ? 'H' : '¶'}
                    </span>
                    <div className="flex-1" />
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingId(block.id);
                          setEditText(block.text);
                          setFormatMenu(null);
                          setVectorMenu(null);
                        }}
                        className="p-1 text-[#666] hover:text-[#fafafa]"
                        title="Edit"
                      >
                        <Edit2 className="h-3 w-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteBlock(block.id);
                        }}
                        className="p-1 text-[#666] hover:text-[#ff4d4f]"
                        title="Delete"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {vectors.length > 0 && (
                    <div className="block-meta">
                      {vectors.map((v) => {
                        const Icon = VECTOR_ICONS[v.type] || Plus;
                        return (
                          <span
                            key={v.id}
                            className={`vector-chip ${v.type} flex items-center gap-1.5 cursor-default`}
                            title={v.content}
                          >
                            <Icon className="h-3 w-3" />
                            <span className="truncate max-w-[140px]">{VECTOR_LABELS[v.type]}</span>
                            {v.source && (
                              <span
                                className="text-[#666]/50 hover:text-[#fafafa] underline ml-1 cursor-pointer"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const src = v.source!;
                                  if (src.kind === 'url')
                                    window.open(src.value, '_blank');
                                }}
                                title="Open source"
                              >
                                <LinkIcon className="h-3 w-3 fill-current" />
                              </span>
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                removeVector(v.id);
                              }}
                              className="ml-1 p-0.5 text-[#666]/50 hover:text-[#fafafa]"
                              title="Remove vector"
                            >
                              <span className="h-3 w-3" style={{ borderTop: '1px solid currentColor', transform: 'rotate(45deg)' }} />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {showVectorMenu && (
          <div ref={vectorMenuRef} className="fixed z-50 bg-[#050505] border border-[#333] rounded p-2 shadow-[0_20px_40px_-10px_rgba(0,0,0,0.7)]" style={{ left: vectorMenu.x, top: vectorMenu.y }}>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#666] mb-2 font-mono">Attach vector</div>
            {['thought', 'objection', 'question', 'alternative', 'reference', 'preserve'].map((type) => {
              const Icon = VECTOR_ICONS[type] || Plus;
              return (
                <button
                  key={type}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!chat || !ui.selectedBlockId) return;
                    attachVector(type as any, ui.selectedBlockId, '');
                    setVectorMenu(null);
                  }}
                  className="flex items-center gap-2 px-3 py-1.5 text-xs text-[#fafafa] hover:bg-[#111] rounded w-full text-left"
                >
                  <Icon className="h-3 w-3 mr-1" />
                  {VECTOR_LABELS[type]}
                </button>
              );
            })}
            <div className="h-[1px] bg-[#1a1a1a] my-1.5" />
            <label className="text-[10px] font-bold uppercase tracking-wider text-[#666] block mb-1 font-mono">Source URL</label>
            <input
              placeholder="https://…"
              className="w-full px-2 py-1.5 border border-[#333] rounded bg-[#050505] text-[#fafafa] text-xs focus:outline-none focus:border-[#fafafa]"
            />
          </div>
        )}
      </div>
    </div>
  );
}
