import { useEffect, useState } from 'react';
import { Sidebar } from './Sidebar';
import { Conversation } from './Conversation';
import { Document } from './Document';
import { ThetaLogo } from './ThetaLogo';
import { GeoBackdrop } from './GeoBackdrop';
import { PanelLeft, Settings, Undo2, Maximize2, Minimize2 } from 'lucide-react';
import { useStoreActions, useActiveChat, useChats, useStore } from '../core/store';
import { shortUid, parseDocHash, docHash } from '../core/docId';
import { CockpitPanel } from './editor/CockpitPanel';

export default function AppShell() {
  const { openSettings, undo, setActiveChat, toggleCockpit } = useStoreActions();
  const chat = useActiveChat();
  const chats = useChats();
  const [copied, setCopied] = useState(false);
  const cockpitOpen = useStore((state) => state.ui.cockpitOpen);

  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      return localStorage.getItem('theta:sidebarOpen') !== '0';
    } catch {
      return true;
    }
  });
  const [sidebarWidth, setSidebarWidth] = useState(() => {
    const v = Number(localStorage.getItem('theta:sidebarWidth'));
    return v >= 200 && v <= 380 ? v : 256;
  });
  const [railWidth, setRailWidth] = useState(() => {
    const v = Number(localStorage.getItem('theta:railWidth'));
    return v >= 300 && v <= 560 ? v : 372;
  });
  const [resizing, setResizing] = useState<'sidebar' | 'rail' | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('theta:sidebarOpen', sidebarOpen ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [sidebarOpen]);
  useEffect(() => {
    try {
      localStorage.setItem('theta:sidebarWidth', String(sidebarWidth));
    } catch {
      /* ignore */
    }
  }, [sidebarWidth]);
  useEffect(() => {
    try {
      localStorage.setItem('theta:railWidth', String(railWidth));
    } catch {
      /* ignore */
    }
  }, [railWidth]);

  // open a document from a shared link (c/<uuid>) after it has loaded
  useEffect(() => {
    if (chat?.id) return;
    const uid = parseDocHash(window.location.hash);
    if (!uid) return;
    const match = chats.find((c) => c.uid === uid && !c.trashedAt);
    if (match) setActiveChat(match.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chats, chat?.id]);

  const copyDocLink = async () => {
    if (!chat?.uid) return;
    const link = location.href.split('#')[0] + docHash(chat.uid);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard unavailable — link still shown in the tooltip */
    }
  };

  const startSidebarResize = (e: React.PointerEvent) => {
    e.preventDefault();
    setResizing('sidebar');
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: PointerEvent) => {
      setSidebarWidth(Math.min(380, Math.max(200, startW + ev.clientX - startX)));
    };
    const onUp = () => {
      setResizing(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startRailResize = (e: React.PointerEvent) => {
    e.preventDefault();
    setResizing('rail');
    const startX = e.clientX;
    const startW = railWidth;
    const onMove = (ev: PointerEvent) => {
      setRailWidth(Math.min(560, Math.max(300, startW - (ev.clientX - startX))));
    };
    const onUp = () => {
      setResizing(null);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const docTitle = chat?.title && chat.title !== 'untitled' ? chat.title : 'untitled';

  return (
    <div className="app">
      <GeoBackdrop />

      <header className="app-header">
        <div className="header-left">
          <button
            className="icon-btn"
            onClick={() => setSidebarOpen((o) => !o)}
            title="Toggle sidebar"
            aria-label="Toggle sidebar"
          >
            <PanelLeft size={16} strokeWidth={1.75} />
          </button>
          <div className="brand">
            <ThetaLogo size={22} />
            <span className="brand-word">theta</span>
          </div>
          <span className="header-sep" />
          <div className="header-crumb">
            <button
              className="crumb-id"
              title={chat?.uid ? `c/${chat.uid} — copy document link` : 'document id'}
              onClick={copyDocLink}
            >
              <span className="crumb-c">c</span>
              <span className="crumb-slash">/</span>
              <span className="crumb-uid" title={chat?.uid}>
                {copied ? 'copied' : shortUid(chat?.uid)}
              </span>
            </button>
            <span className="crumb-slash">/</span>
            <span className="crumb-title">{docTitle}</span>
          </div>
        </div>
        <div className="header-right">
          <button className="icon-btn" onClick={undo} title="Undo last change">
            <Undo2 size={15} strokeWidth={1.75} />
          </button>
          <button
            className="icon-btn"
            onClick={() => toggleCockpit()}
            title={cockpitOpen ? 'Close cockpit' : 'Open cockpit'}
          >
            {cockpitOpen ? <Minimize2 size={14} strokeWidth={1.75} /> : <Maximize2 size={14} strokeWidth={1.75} />}
          </button>
          <button className="icon-btn" onClick={openSettings} title="Settings">
            <Settings size={15} strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <div className="app-body">
        {sidebarOpen && (
          <aside className="sidebar" style={{ width: sidebarWidth }}>
            <Sidebar />
            <div
              className={`resize-handle ${resizing === 'sidebar' ? 'dragging' : ''}`}
              onPointerDown={startSidebarResize}
            />
          </aside>
        )}

        <main className="document-pane">
          <Document />
        </main>

        <aside className="conversation-pane" style={{ width: railWidth }}>
          <Conversation />
          <div
            className={`resize-handle rail ${resizing === 'rail' ? 'dragging' : ''}`}
            onPointerDown={startRailResize}
          />
        </aside>
      </div>

      {cockpitOpen && <CockpitPanel isOpen={cockpitOpen} />}
    </div>
  );
}
