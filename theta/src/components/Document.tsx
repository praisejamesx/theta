import { useState } from 'react';
import {
  useStoreActions,
  useActiveChat,
  useUI,
} from '../core/store';
import {
  getVectorsForBlock,
  blocksToMarkdown,
} from '../core/ops';
import { MoreHorizontal, Edit2, Trash2, Link, FileText } from 'lucide-react';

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

  if (!chat) return null;

  return (
    <div className="w-96 border-l border-line bg-white shrink-0 flex flex-col min-w-[300px]">
      <header className="h-12 border-b border-line bg-white/95 backdrop-blur flex items-center justify-between px-4 shrink-0 z-10">
        <div className="flex items-center gap-2">
          <div className="h-2 w-2 rounded-full bg-ink" />
          <span className="text-xs font-medium text-slate uppercase tracking-wider">
            Working document
          </span>
        </div>
        <button
          onClick={() => {
            if (!chat) return;
            const md = blocksToMarkdown(chat);
            const blob = new Blob([md], { type: 'text/markdown' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${chat.title.replace(/\s+/g, '_')}.md`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          className="p-2 text-slate hover:text-ink hover:bg-mist rounded transition"
          title="Export markdown"
        >
          <FileText className="h-4 w-4" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {chat.blocks.length === 0 && (
          <div className="text-center py-20 text-xs text-slate uppercase tracking-wider">
            Empty document
          </div>
        )}
        {chat.blocks.map((block) => {
          const vectors = getVectorsForBlock(chat, block.id);
          const isSelected = ui.selectedBlockId === block.id;
          const isEditing = editingId === block.id;
          return (
            <div
              key={block.id}
              className={`block ${
                isSelected ? 'selected' : ''
              } ${vectors.some((v) => v.type === 'preserve') ? 'preserved' : ''}
                cursor-pointer group`}
              onClick={() => {
                setEditingId(null);
                selectBlock(block.id);
              }}
              onDoubleClick={() => {
                setEditingId(block.id);
                setEditText(block.text);
              }}
            >
              {isEditing ? (
                <div className="flex gap-2">
                  <input
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    onBlur={() => {
                      if (chat) {
                        replaceBlock(block.id, editText);
                        setEditingId(null);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (chat) {
                          replaceBlock(block.id, editText);
                          setEditingId(null);
                        }
                      }
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    className="flex-1 text-sm border border-line rounded px-2 py-1 bg-white focus:outline-none focus:border-ink"
                    autoFocus
                  />
                  <button
                    onClick={() => setEditingId(null)}
                    className="p-1 text-slate hover:text-ink"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  <span className="text-[10px] text-slate/50 mt-0.5 self-start">
                    {block.type === 'heading' ? 'H' : '¶'}
                  </span>
                  <div className="flex-1 text-sm leading-relaxed whitespace-pre-wrap break-words text-ink">
                    {block.text || '(empty)'}
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingId(block.id);
                        setEditText(block.text);
                      }}
                      className="p-1 text-slate hover:text-ink"
                      title="Edit"
                    >
                      <Edit2 className="h-3 w-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (chat) deleteBlock(block.id);
                      }}
                      className="p-1 text-slate hover:text-red-600"
                      title="Delete"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}

              {vectors.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {vectors.map((v) => {
                    const icon =
                      v.type === 'preserve'
                        ? '🔒'
                        : v.type === 'objection'
                        ? '⚠️'
                        : v.type === 'question'
                        ? '❓'
                        : v.type === 'alternative'
                        ? '↗️'
                        : v.type === 'reference'
                        ? '📎'
                        : '💭';
                    return (
                      <span
                        key={v.id}
                        className={`vector-chip ${
                          v.type as string
                        } flex items-center gap-1.5 cursor-pointer`}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeVector(v.id);
                        }}
                      >
                        <span>{icon}</span>
                        <span className="truncate max-w-[120px]">{v.content}</span>
                        {v.source && (
                          <span
                            className="text-slate/50 hover:text-ink underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              const src = v.source!;
                              if (src.kind === 'url')
                                window.open(src.value, '_blank');
                            }}
                            title="Open source"
                          >
                            <Link className="h-3 w-3 fill-current" />
                          </span>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            removeVector(v.id);
                          }}
                          className="p-0.5 ml-1 text-slate/40 hover:text-ink"
                          title="Remove vector"
                        >
                          <MoreHorizontal className="h-3 w-3" />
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

      <div className="border-t border-line bg-white p-3 shrink-0">
        <div className="flex gap-2">
          {['thought', 'objection', 'question', 'alternative', 'reference', 'preserve'].map(
            (type) => (
              <button
                key={type}
                onClick={() => {
                  if (!chat || !ui.selectedBlockId) return;
                  attachVector(type as any, ui.selectedBlockId, '');
                }}
                className={`px-2 py-1.5 text-xs rounded border transition ${
                  ui.activeVectorType === type
                    ? 'bg-ink text-white border-ink'
                    : 'border-line text-slate hover:bg-mist hover:text-ink'
                }`}
                title={type}
              >
                {type === 'preserve' ? '🔒' : type === 'objection' ? '⚠️' : type === 'question' ? '❓' : type === 'alternative' ? '↗️' : type === 'reference' ? '📎' : '💭'}
              </button>
            ),
          )}
        </div>
        <div className="mt-2">
          <label className="text-[10px] text-slate uppercase tracking-wider block mb-1">
            Vector content
          </label>
          <input
            placeholder="What do you think about this passage?…"
            className="w-full px-2 py-1.5 text-xs border border-line rounded bg-white focus:outline-none focus:border-ink"
          />
          <div className="flex gap-2 mt-2">
            <label className="text-[10px] text-slate uppercase tracking-wider block mb-1">
              Attach source
            </label>
            <input
              placeholder="URL or file…"
              className="w-full px-2 py-1.5 text-xs border border-line rounded bg-white focus:outline-none focus:border-ink"
            />
          </div>
          <button
            onClick={() => {
              if (!chat || !ui.selectedBlockId) return;
              attachVector(ui.activeVectorType ?? 'thought', ui.selectedBlockId, '');
            }}
            className="mt-2 w-full py-1.5 text-xs font-medium text-white bg-ink rounded hover:bg-ink/90 transition"
            disabled={!ui.selectedBlockId}
          >
            Attach vector to selection
          </button>
          {!ui.selectedBlockId && (
            <p className="text-[10px] text-slate mt-1">
              Select a passage in the document first.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
