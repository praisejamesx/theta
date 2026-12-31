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
    <div className="h-full w-full flex flex-col">
      {settingsOpen ? (
        <div className="absolute inset-0 z-50 bg-white/90 backdrop-blur-sm flex items-center justify-center">
          <div className="bg-white border border-line p-6 rounded-lg w-full max-w-md shadow-xl">
            <h2 className="text-lg font-medium text-ink mb-4">Settings</h2>
            <SettingsForm />
            <button
              onClick={() => closeSettings()}
              className="mt-4 text-sm text-slate underline"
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
      className="space-y-4"
    >
      <div>
        <label className="block text-xs font-medium text-slate mb-1">
          AI provider
        </label>
        <select
          value={provider}
          onChange={(e) =>
            setProvider((e.target.value as any) ?? 'mock')
          }
          className="w-full px-3 py-2 border border-line rounded text-sm bg-white"
        >
          <option value="mock">Mock (no key needed — works immediately)</option>
          <option value="openai">OpenAI</option>
          <option value="anthropic">Anthropic</option>
        </select>
        <p className="text-xs text-slate mt-1">
          Mock mode demonstrates the interaction model without any API key.
        </p>
      </div>
      <div>
        <label className="block text-xs font-medium text-slate mb-1">
          API key (stored locally only)
        </label>
        <input
          type="password"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          placeholder="sk-…"
          className="w-full px-3 py-2 border border-line rounded text-sm bg-white"
        />
        <p className="text-xs text-slate mt-1">
          Your key never leaves your machine. θ does not train on your data.
        </p>
      </div>
      <div className="text-xs text-slate">
        θ does not train custom models. Your data is yours — export, delete,
        or take it anywhere.
      </div>
    </form>
  );
}
