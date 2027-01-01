import { useState } from 'react';
import { Sidebar } from './Sidebar';
import { Conversation } from './Conversation';
import { Document } from './Document';
import { ThetaLogo } from './ThetaLogo';
import { Menu, Settings } from 'lucide-react';
import { useStoreActions } from '../core/store';

export default function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const { openSettings } = useStoreActions();

  return (
    <div className="app">
      <div className="moodboard">
        {/* Euclidean perfect circles */}
        <div className="moodboard-circle euclid-1" />
        <div className="moodboard-circle euclid-2" />
        <div className="moodboard-circle euclid-3" />

        {/* Archimedean spiral arcs */}
        <div className="moodboard-arc arch-1" />
        <div className="moodboard-arc arch-2" />

        {/* Riemannian curved latitude lines */}
        <div className="moodboard-riemann riemann-1" />
        <div className="moodboard-riemann riemann-2" />

        {/* Ptolemaic epicycles - small circles on deferents */}
        <div className="moodboard-epicycle epicycle-1" />
        <div className="moodboard-epicycle epicycle-2" />
        <div className="moodboard-epicycle epicycle-3" />

        {/* Ptolemaic spokes */}
        <div className="moodboard-spoke spoke-1" />
        <div className="moodboard-spoke spoke-2" />
        <div className="moodboard-spoke spoke-3" />

        {/* Technical drawing lines */}
        <div className="moodboard-line line-1" />
        <div className="moodboard-line line-2" />
        <div className="moodboard-line line-3" />

        {/* Golden ratio spiral nodes */}
        <div className="moodboard-node node-1" />
        <div className="moodboard-node node-2" />
        <div className="moodboard-node node-3" />
        <div className="moodboard-node node-4" />
        <div className="moodboard-node node-5" />
      </div>

      <header className="app-header">
        <div className="header-left">
          <button
            className="btn-icon"
            onClick={() => setSidebarOpen((o) => !o)}
            aria-label="Toggle sidebar"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="logo" onClick={() => setSidebarOpen((o) => !o)} style={{ cursor: 'pointer' }}>
            <ThetaLogo size={26} />
            <span className="logo-word">theta</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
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

        <div className="document-pane">
          <Document />
        </div>

        <div className="conversation-pane">
          <Conversation />
        </div>
      </div>
    </div>
  );
}
