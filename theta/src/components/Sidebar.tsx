import { useState } from 'react';
import { useChats, useActiveChat, useStoreActions } from '../core/store';
import type { Chat } from '../core/types';
import { Search, Plus, X, Lock } from 'lucide-react';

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
  const chats = useChats();
  const activeChatId = useActiveChat()?.id;
  const { createChat, setActiveChat, deleteChat } = useStoreActions();

  const sorted = [...chats].sort((a, b) => b.updatedAt - a.updatedAt);
  const filtered = sorted.filter((c) =>
    (c.title || 'untitled').toLowerCase().includes(query.toLowerCase()),
  );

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
                  title="Delete"
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteChat(chat.id);
                  }}
                >
                  <X size={12} strokeWidth={1.75} />
                </button>
              </div>
              <div className="doc-item-meta">
                {wordCount(chat)} words · {timeAgo(chat.updatedAt)}
              </div>
            </div>
          ))
        )}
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
    </div>
  );
}
