import { useState } from 'react';
import { useChats, useActiveChat, useStoreActions } from '../core/store';
import { Search, Plus } from 'lucide-react';

export function Sidebar() {
  const [query, setQuery] = useState('');
  const chats = useChats();
  const activeChatId = useActiveChat()?.id;
  const { createChat, setActiveChat, deleteActiveChat } = useStoreActions();

  const filtered = chats.filter((c) =>
    c.title.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="sidebar-header">
        works
      </div>

      <div className="sidebar-search">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate/50" />
        <input
          type="text"
          placeholder="Search works…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="sidebar-search-input"
        />
      </div>

      <button
        onClick={() => createChat()}
        className="new-work-button"
      >
        <Plus className="h-4 w-4" /> Start new
      </button>

      <div className="sidebar-list">
        {filtered.length === 0 ? (
          <div className="px-4 py-8 text-center text-[10px] text-slate uppercase tracking-wider font-mono">
            No works
          </div>
        ) : (
          filtered.map((chat) => (
            <div
              key={chat.id}
              onClick={() => setActiveChat(chat.id)}
              className={`sidebar-item ${chat.id === activeChatId ? 'active' : ''}`}
            >
              <div className="w-3 h-3 rounded-full bg-slate/40 flex-shrink-0" />
              <span className="sidebar-item-title">{chat.title}</span>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteActiveChat();
                }}
                className="p-1 text-slate/40 hover:text-red-500 opacity-0 group-hover:opacity-100"
                title="Delete"
              >
                <span className="h-3 w-3" style={{ borderTop: '1px solid currentColor', transform: 'rotate(45deg)' }} />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="app-footer">
        theta v0.1.0
      </div>
    </div>
  );
}
