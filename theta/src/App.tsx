import { useEffect } from 'react';
import { useStoreActions, useUI } from './core/store';
import AppShell from './components/AppShell';

export default function App() {
  const { load, closeSettings } = useStoreActions();
  const { settingsOpen } = useUI();
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="app tech-grid">
      {settingsOpen ? (
        <div className="settings-panel">
          <div className="settings-card">
            <h2 className="settings-title">Settings</h2>
            <SettingsForm />
            <button
              onClick={closeSettings}
              className="mt-4 text-sm text-[#8a8fa5] underline font-mono"
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <AppShell />
      )}
    </div>
  );
}

function SettingsForm() {
  const { setApiKey, setProvider, closeSettings } = useStoreActions();
  const { apiKey, provider } = useUI();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        closeSettings();
      }}
      className="space-y-6"
    >
      <div className="settings-field">
        <label className="settings-label">AI provider</label>
        <select
          value={provider}
          onChange={(e) =>
            setProvider((e.target.value as any) ?? 'mock')
          }
          className="settings-select"
        >
          <option value="mock">Mock (no key needed — works immediately)</option>
          <option value="openai">OpenAI</option>
          <option value="anthropic">Anthropic</option>
        </select>
        <p className="settings-hint">
          Mock mode demonstrates the interaction model without any API key.
        </p>
      </div>
      <div className="settings-field">
        <label className="settings-label">API key (stored locally only)</label>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="sk-…"
          className="settings-input"
        />
        <p className="settings-hint">
          Your key never leaves your machine. θ does not train on your data.
        </p>
      </div>
      <div className="settings-hint font-mono">
        θ does not train custom models. Your data is yours — export, delete,
        or take it anywhere.
      </div>
    </form>
  );
}
