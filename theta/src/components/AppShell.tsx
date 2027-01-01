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
    <div className="app hud-bg">
      <div className="moodboard">
        <div className="moodboard-circle" style={{
          top: '10%', left: '10%', width: '300px', height: '300px',
        }} />
        <div className="moodboard-circle" style={{
          bottom: '15%', right: '10%', width: '400px', height: '400px',
        }} />
        <div className="moodboard-arc" style={{
          top: '40%', left: '5%', width: '500px', height: '500px',
          borderTop: 'none', borderLeft: 'none',
        }} />
        <div className="moodboard-line" style={{
          top: '20%', left: '0', width: '100vw',
        }} />
        <div className="moodboard-line" style={{
          top: '60%', left: '0', width: '100vw',
        }} />
        <div className="moodboard-line" style={{
          top: '30%', left: '-50vw', width: '200vw', transform: 'rotate(15deg)',
        }} />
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
            <ThetaLogo size={24} />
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

        {/* Document - CENTER / MAIN */}
        <div className="document-pane">
          <Document />
        </div>

        {/* Conversation - RIGHT RAIL */}
        <div className="conversation-pane">
          <Conversation />
        </div>
      </div>
    </div>
  );
}
