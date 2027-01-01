import { useState, useEffect } from 'react';
import { useChats, useActiveChat, useStoreActions } from '../core/store';
import type { Chat } from '../core/types';
import { Search, Plus, Trash2, RotateCcw, Trash, Lock, X } from 'lucide-react';
import { shortUid } from '../core/docId';

function timeAgo(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'now';
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d`;
}

function wordCount(chat: Chat): number {
  return chat.blocks.reduce((n, b) => {
    if (!b.text) return n;
    return n + b.text.trim().split(/\s+/).filter(Boolean).length;
  }, 0);
}

export function Sidebar() {
  const [query, setQuery] = useState('');
  const [trashOpen, setTrashOpen] = useState(false);
  const [emptyConfirm, setEmptyConfirm] = useState(false);
  const chats = useChats();
  const activeChatId = useActiveChat()?.id;
  const { createChat, setActiveChat, deleteChat, restoreChat, deleteChatForever, emptyTrash } = useStoreActions();

  const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt);
  const activeDocs = sorted.filter((c) => !c.trashedAt);
  const trashedDocs = sorted.filter((c) => !!c.trashedAt);
  const trashCount = trashedDocs.length;
  const filtered = activeDocs.filter((c) =>
    (c.title || 'untitled').toLowerCase().includes(query.toLowerCase()),
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTrashOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="sidebar-inner">
      <div className="sidebar-search">
        <Search size={13} strokeWidth={1.75} />
        <input
          type="text"
          placeholder="search documents"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <button className="new-doc-btn" onClick={() => createChat()}>
        <Plus size={14} strokeWidth={1.75} />
        <span>Start new</span>
      </button>

      <div className="sidebar-list">
        {filtered.length === 0 ? (
          <div className="sidebar-empty">{query ? 'no matches' : 'no documents yet'}</div>
        ) : (
          filtered.map((chat) => (
            <div
              key={chat.id}
              className={`doc-item ${chat.id === activeChatId ? 'active' : ''}`}
              onClick={() => setActiveChat(chat.id)}
            >
              <div className="doc-item-top">
                <span className="doc-item-title">
                  {chat.title && chat.title !== 'untitled' ? chat.title : 'untitled'}
                </span>
                <button
                  className="doc-item-delete"
                  title="Move to trash"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteChat(chat.id);
                  }}
                >
                  <Trash2 size={12} strokeWidth={1.75} />
                </button>
              </div>
              <div className="doc-item-meta" title={chat.uid ? `c/${chat.uid}` : ''}>
                {wordCount(chat)} words · {timeAgo(chat.updatedAt)} · c/{shortUid(chat.uid)}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="sidebar-trash">
        <button
          className="sidebar-trash-btn"
          onClick={() => setTrashOpen(true)}
          title="Trash"
        >
          <Trash2 size={13} strokeWidth={1.75} />
          <span>trash</span>
          {trashCount > 0 && <span className="badge">{trashCount}</span>}
        </button>
      </div>

      <div className="sidebar-foot">
        <span
          className="sidebar-secure"
          title="documents and API keys are encrypted on this device (AES-256-GCM). Keys are sent only to the provider you choose — no accounts, no telemetry."
        >
          <Lock size={9} strokeWidth={2.2} />
          encrypted on this device
        </span>
        <span className="sidebar-saved">
          <span className="status-dot" />
          saved
        </span>
      </div>

      {trashOpen && (
        <div className="trash-overlay" onClick={() => setTrashOpen(false)}>
          <div className="trash-panel" onClick={(e) => e.stopPropagation()}>
            <div className="trash-head">
              <div className="trash-title">trash</div>
              <div className="trash-count">
                {trashCount} {trashCount === 1 ? 'document' : 'documents'}
              </div>
              <button
                className="trash-close"
                onClick={() => setTrashOpen(false)}
                title="Close"
              >
                <X size={13} strokeWidth={1.75} />
              </button>
            </div>

            {emptyConfirm ? (
              <div className="trash-empty-confirm">
                <div>
                  delete {trashCount} document{trashCount === 1 ? '' : 's'} forever?
                </div>
                <div className="trash-actions">
                  <button
                    className="trash-empty-cancel"
                    onClick={() => setEmptyConfirm(false)}
                  >
                    cancel
                  </button>
                  <button
                    className="trash-empty-danger"
                    onClick={() => {
                      setEmptyConfirm(false);
                      emptyTrash();
                      setTrashOpen(false);
                    }}
                  >
                    empty forever
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="trash-list">
                  {trashedDocs.length === 0 ? (
                    <div className="trash-empty">trash is empty</div>
                  ) : (
                    trashedDocs.map((chat) => (
                      <div
                        key={chat.id}
                        className="trash-item"
                      >
                        <div className="trash-item-top">
                          <span className="trash-item-title">
                            {chat.title && chat.title !== 'untitled'
                              ? chat.title
                              : 'untitled'}
                          </span>
                          <button
                            className="trash-item-restore"
                            title="Restore"
                            onClick={(e) => {
                              e.stopPropagation();
                              restoreChat(chat.id);
                              setTrashOpen(false);
                            }}
                          >
                            <RotateCcw size={12} strokeWidth={1.75} />
                          </button>
                          <button
                            className="trash-item-delete"
                            title="Delete forever"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteChatForever(chat.id);
                              setTrashOpen(false);
                            }}
                          >
                            <Trash size={12} strokeWidth={1.75} />
                          </button>
                        </div>
                        <div className="trash-item-meta">
                          deleted {timeAgo(chat.trashedAt ?? 0)} ·
                          {wordCount(chat)} words ·
                          c/{shortUid(chat.uid)}
                        </div>
                      </div>
                    ))
                  )}
                </div>
                <div className="trash-foot">
                  <button className="trash-close" onClick={() => setTrashOpen(false)}>
                    close
                  </button>
                  {trashCount > 0 && (
                    <button
                      className="trash-empty-btn"
                      onClick={() => setEmptyConfirm(true)}
                    >
                      empty trash
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
