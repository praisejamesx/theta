import { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Conversation } from './Conversation';
import { Document } from './Document';
import { Menu, Settings } from 'lucide-react';
import { useStoreActions } from '../core/store';
import { ThetaLogo } from './ThetaLogo';

export default function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { openSettings } = useStoreActions();

  return (
    <div className="h-full w-full flex flex-col overflow-hidden">
      <header className="h-12 border-b border-line bg-white flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen((o) => !o)}
            className="p-2 hover:bg-mist rounded text-slate"
            aria-label="Toggle sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <ThetaLogo size={22} />
            <span className="text-xs font-medium uppercase tracking-widest text-slate">
              theta
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={openSettings}
            className="p-2 hover:bg-mist rounded text-slate"
            title="Settings"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {sidebarOpen && (
          <aside className="w-72 border-r border-line bg-white shrink-0 flex flex-col">
            <Sidebar />
          </aside>
        )}

        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex-1 flex overflow-hidden">
            <Conversation />
            <Document />
          </div>
        </div>
      </div>
    </div>
  );
}
