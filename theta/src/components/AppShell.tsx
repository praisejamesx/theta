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
        {/* Euclidean perfect circles */}
        <div className="moodboard-circle euclid-1" />
        <div className="moodboard-circle euclid-2" />
        <div className="moodboard-circle euclid-3" />
        {/* Archimedean spiral arcs */}
        <div className="moodboard-arc arch-1" />
        <div className="moodboard-arc arch-2" />
        {/* Riemannian curved latitude lines */}
        <div className="moodboard-riemann" style={{
          top: '25%', left: '20%', width: '180px', height: '180px',
          opacity: 0.04,
        }} />
        {/* Ptolemaic epicycles - small circles on deferents */}
        <div className="moodboard-epicycle" style={{
          top: '15%', left: '35%', width: '60px', height: '60px',
          opacity: 0.03,
        }} />
        <div className="moodboard-epicycle" style={{
          bottom: '20%', right: '25%', width: '90px', height: '90px',
          opacity: 0.03,
        }} />
        {/* Ptolemaic spokes */}
        <div className="moodboard-spoke" style={{
          top: '50%', left: '50%', width: '400px',
          transform: 'translate(-50%, -50%) rotate(30deg)',
        }} />
        <div className="moodboard-spoke" style={{
          top: '50%', left: '50%', width: '350px',
          transform: 'translate(-50%, -50%) rotate(150deg)',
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
