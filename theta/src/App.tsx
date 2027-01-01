import { useEffect } from 'react';
import { useStore, useStoreActions, useUI } from './core/store';
import AppShell from './components/AppShell';
import { X } from 'lucide-react';

export default function App() {
  const { load, closeSettings } = useStoreActions();
  const { settingsOpen } = useUI();

  useEffect(() => {
    // Make sure there is always a document to render immediately, then hydrate from IndexedDB.
    const s = useStore.getState();
    if (!s.activeChatId || s.chats.length === 0) {
      s.createChat();
    }
    void load();
  }, [load]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSettings();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, closeSettings]);

  return (
    <>
      <AppShell />
      {settingsOpen && <SettingsOverlay />}
    </>
  );
}

function SettingsOverlay() {
  const { setApiKey, setProvider, closeSettings } = useStoreActions();
  const { apiKey, provider } = useUI();

  return (
    <div
      className="settings-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeSettings();
      }}
    >
      <div className="settings-card">
        <div className="settings-head">
          <h2 className="settings-title">settings</h2>
          <button className="icon-btn" onClick={closeSettings} title="Close">
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>

        <div className="settings-field">
          <label className="settings-label">ai provider</label>
          <select
            value={provider}
            onChange={(e) => setProvider(e.target.value as 'mock' | 'openai' | 'anthropic')}
            className="settings-select"
          >
            <option value="mock">mock — works immediately, no key</option>
            <option value="openai">openai</option>
            <option value="anthropic">anthropic</option>
          </select>
          <p className="settings-hint">
            mock mode demonstrates the interaction model locally. Bring a key for real drafting.
          </p>
        </div>

        <div className="settings-field">
          <label className="settings-label">api key — stored on this device only</label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder="sk-…"
            className="settings-input"
          />
          <p className="settings-hint">
            Your key never leaves this machine. theta does not train on your work.
          </p>
        </div>

        <div className="settings-foot">
          <span className="settings-hint">export, delete, or take your work anywhere.</span>
          <button className="mini-btn primary" onClick={closeSettings}>
            done
          </button>
        </div>
      </div>
    </div>
  );
}
