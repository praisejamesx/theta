import { useEffect, useState } from 'react';
import { useStore, useStoreActions, useUI } from './core/store';
import AppShell from './components/AppShell';
import { ExternalLink, RefreshCw, X } from 'lucide-react';
import {
  PROVIDERS,
  PROVIDER_GROUPS,
  getProvider,
  providerReadiness,
  providerWire,
  resolveModel,
  listModels,
  type ProviderConfig,
  type Wire,
} from './core/providers';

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
  const { setProvider, setProviderConfig, closeSettings } = useStoreActions();
  const { provider, providers } = useUI();
  const def = getProvider(provider);
  const cfg: ProviderConfig = providers[provider] ?? {};
  const ready = providerReadiness(provider, cfg);
  const wire = providerWire(def, cfg);

  const [models, setModels] = useState<string[]>([]);
  const [fetchState, setFetchState] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [fetchError, setFetchError] = useState('');
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    setModels([]);
    setFetchState('idle');
    setFetchError('');
    setShowKey(false);
  }, [provider]);

  const hints = models.length ? models : def.modelsHint;
  const datalistId = `models-${provider}`;
  const patch = (p: Partial<ProviderConfig>) => setProviderConfig(provider, p);
  const model = resolveModel(def, cfg);

  const fetchModels = async () => {
    setFetchState('loading');
    setFetchError('');
    try {
      const list = await listModels(provider, cfg);
      setModels(list);
      setFetchState('ok');
      if (!list.length) setFetchError('the endpoint returned no models');
    } catch (e) {
      setFetchState('error');
      setFetchError(e instanceof Error ? e.message : 'could not list models');
    }
  };

  return (
    <div
      className="settings-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeSettings();
      }}
    >
      <div className="settings-card settings-wide">
        <div className="settings-head">
          <div>
            <h2 className="settings-title">settings</h2>
            <p className="settings-sub">
              bring your own key or endpoint — stored on this device only, never sent anywhere
              except the provider you choose.
            </p>
          </div>
          <button className="icon-btn" onClick={closeSettings} title="Close">
            <X size={15} strokeWidth={1.75} />
          </button>
        </div>

        <div className="settings-grid">
          <nav className="settings-nav">
            {PROVIDER_GROUPS.map((g) => (
              <div key={g.key} className="settings-nav-group">
                <div className="settings-nav-label">{g.label}</div>
                {PROVIDERS.filter((p) => p.group === g.key).map((p) => {
                  const r = providerReadiness(p.id, providers[p.id]);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      className={`settings-nav-item ${p.id === provider ? 'active' : ''}`}
                      onClick={() => setProvider(p.id)}
                    >
                      <span className="settings-nav-name">{p.label}</span>
                      {r.ready && <span className="settings-nav-dot" title="configured" />}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="settings-body">
            <div className="settings-body-head">
              <div>
                <div className="settings-provider-name">{def.label}</div>
                <div className="settings-provider-note">{def.note}</div>
              </div>
              {def.keyUrl && (
                <a
                  className="settings-link"
                  href={def.keyUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  get a key <ExternalLink size={11} strokeWidth={1.75} />
                </a>
              )}
            </div>

            {def.customWire && (
              <div className="settings-field">
                <label className="settings-label">wire format</label>
                <select
                  className="settings-select"
                  value={wire}
                  onChange={(e) => patch({ wire: e.target.value as Wire })}
                >
                  <option value="openai">openai-compatible — /chat/completions</option>
                  <option value="anthropic">anthropic-compatible — /messages</option>
                  <option value="google">google-compatible — :streamGenerateContent</option>
                </select>
              </div>
            )}

            <div className="settings-field">
              <label className="settings-label">
                base url {def.customWire ? '' : '— override for proxies'}
              </label>
              <input
                className="settings-input"
                value={cfg.baseUrl ?? ''}
                onChange={(e) => patch({ baseUrl: e.target.value })}
                placeholder={def.baseUrl || 'https://…/v1'}
                spellCheck={false}
              />
            </div>

            <div className="settings-field">
              <label className="settings-label">
                api key {def.keyOptional ? '— optional' : ''} — stored on this device only
              </label>
              <div className="settings-key-row">
                <input
                  className="settings-input"
                  type={showKey ? 'text' : 'password'}
                  value={cfg.apiKey ?? ''}
                  onChange={(e) => patch({ apiKey: e.target.value })}
                  placeholder={def.keyOptional ? 'not required' : 'sk-…'}
                  spellCheck={false}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => setShowKey((v) => !v)}
                >
                  {showKey ? 'hide' : 'show'}
                </button>
              </div>
            </div>

            <div className="settings-field">
              <label className="settings-label">model</label>
              <div className="settings-key-row">
                <input
                  className="settings-input"
                  list={datalistId}
                  value={cfg.model ?? ''}
                  onChange={(e) => patch({ model: e.target.value })}
                  placeholder={
                    def.defaultModel || (def.id === 'ollama' ? 'e.g. qwen3' : 'model id')
                  }
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="mini-btn"
                  onClick={() => void fetchModels()}
                  disabled={fetchState === 'loading'}
                  title="Fetch available models from this endpoint"
                >
                  <RefreshCw
                    size={11}
                    strokeWidth={1.75}
                    className={fetchState === 'loading' ? 'spin' : ''}
                  />
                  models
                </button>
                <datalist id={datalistId}>
                  {hints.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>
              <p className="settings-hint">
                {fetchState === 'loading'
                  ? 'fetching model list…'
                  : fetchState === 'error'
                    ? fetchError
                    : fetchState === 'ok'
                      ? `${models.length} models available — pick one from the list or type any id.`
                      : model
                        ? `active model: ${model}`
                        : 'choose a model id, or fetch the list from the endpoint.'}
              </p>
            </div>

            <div className="settings-foot">
              <span className={`settings-state ${ready.ready ? 'ok' : ''}`}>
                {ready.ready
                  ? `active — ${def.label}${model ? ` · ${model}` : ''}`
                  : `missing ${ready.missing === 'apiKey' ? 'api key' : ready.missing === 'baseUrl' ? 'base URL' : 'model'}`}
              </span>
              <button className="mini-btn primary" onClick={closeSettings}>
                done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
