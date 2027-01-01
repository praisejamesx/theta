import { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Conversation } from './Conversation';
import { Document } from './Document';
import { ThetaLogo } from './ThetaLogo';
import { Menu, Settings } from 'lucide-react';
import { useUI, useStoreActions } from '../core/store';

export default function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { openSettings } = useStoreActions();

  return (
    <div className="app tech-grid">
      <header className="app-header">
        <div className="logo" onClick={() => setSidebarOpen((o) => !o)} style={{ cursor: 'pointer' }}>
          <ThetaLogo size={26} />
          <span className="logo-word">theta</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="btn-icon"
            onClick={() => setSidebarOpen((o) => !o)}
            aria-label="Toggle sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <button
            className="btn-icon"
            onClick={openSettings}
            title="Settings"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </header>

      <div className="app-body">
        {sidebarOpen && <aside className="sidebar"><Sidebar /></aside>}

        <div className="main-pane">
          <div className="conversation">
            <Conversation />
          </div>
          <div className="document-pane">
            <Document />
          </div>
        </div>
      </div>
    </div>
  );
}
