import { useState } from 'react';
import { useChats, useActiveChat, useStoreActions } from '../core/store';
import { Plus, Search, Square, ChevronRight } from 'lucide-react';

export function Sidebar() {
  const [query, setQuery] = useState('');
  const chats = useChats();
  const activeChatId = useActiveChat()?.id;
  const {
    createChat,
    setActiveChat,
    deleteActiveChat,
  } = useStoreActions();

  const filtered = chats.filter((c) =>
    c.title.toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <div className="p-4 border-b border-line bg-white shrink-0">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate" />
          <input
            type="text"
            placeholder="Search works…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-sm border border-line rounded bg-mist/50 focus:outline-none focus:border-ink"
          />
        </div>
      </div>

      <button
        onClick={() => createChat()}
        className="w-full flex items-center gap-2 px-4 py-2 text-sm text-ink hover:bg-mist transition border-b border-line bg-white"
      >
        <Plus className="h-4 w-4" /> New work
      </button>

      <div className="flex-1 overflow-y-auto p-1">
        {filtered.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-slate uppercase tracking-wider">
            No works
          </div>
        ) : (
          filtered.map((chat) => (
            <div
              key={chat.id}
              onClick={() => {
                setActiveChat(chat.id);
              }}
              className={`flex items-center gap-3 px-3 py-2 text-sm rounded hover:bg-mist cursor-pointer transition ${
                chat.id === activeChatId
                  ? 'bg-mist/50 border-r-2 border-ink font-medium'
                  : 'text-slate'
              }`}
            >
              <Square className="h-4 w-4 text-slate/40" />
              <div className="flex-1 truncate">{chat.title}</div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteActiveChat();
                }}
                className="p-1 text-slate/40 hover:text-ink opacity-0 group-hover:opacity-100"
                title="Delete"
              >
                <ChevronRight className="h-3 w-3 rotate-45" />
              </button>
            </div>
          ))
        )}
      </div>

      <div className="p-3 border-t border-line bg-white text-xs text-slate">
        θ v0.1.0 — prototype
      </div>
    </div>
  );
}
