import { useEffect, useRef, useState } from 'react';
import { useStore, useStoreActions, useUI } from './core/store';
import AppShell from './components/AppShell';
import { Check, ExternalLink, RefreshCw, X } from 'lucide-react';
import {
  PROVIDERS,
  PROVIDER_GROUPS,
  getProvider,
  providerReadiness,
  providerWire,
  resolveBase,
  resolveModel,
  getCachedModels,
  isKeyVerified,
  listModels,
  verifyProviderKey,
  chatModels,
  pickDefaultModel,
  type ProviderConfig,
  type Wire,
} from './core/providers';
import { autoImportLocalCredentials } from './core/localAuth';

export default function App() {
  const { load, closeSettings, hydrateSecrets } = useStoreActions();
  const { settingsOpen } = useUI();

  useEffect(() => {
    // Make sure there is always a document to render immediately, then hydrate from IndexedDB.
    // Only create one fresh document when there is genuinely nothing (active id can persist
    // across reloads while chats are still hydrated) so blank untitled docs never pile up.
    const s = useStore.getState();
    if (!s.activeChatId && s.chats.length === 0) {
      s.createChat();
    }
    void (async () => {
      await hydrateSecrets();
      // pick up keys already on this machine (opencode, env vars) and warm the model cache
      await autoImportLocalCredentials().catch(() => {});
    })();
    void load();
  }, [load, hydrateSecrets]);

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

/* ------------------------------------------------------------------ */
/* Model picker — searchable combobox over the live model list         */
/* ------------------------------------------------------------------ */
function ModelPicker({
  models,
  value,
  onChange,
}: {
  models: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const blurTimer = useRef<number | null>(null);
  const hasList = models.length > 0;
  const list = chatModels(models);
  const q = query.trim().toLowerCase();
  const filtered = (q ? list.filter((m) => m.toLowerCase().includes(q)) : list).slice(0, 100);
  const showMenu = open && hasList;

  return (
    <div className="model-picker">
      <input
        className="settings-input"
        value={showMenu ? query : value}
        placeholder={
          showMenu
            ? value || 'search models…'
            : models.length === 0
              ? 'model id'
              : value || 'search models…'
        }
        spellCheck={false}
        autoComplete="off"
        onFocus={() => {
          if (blurTimer.current !== null) {
            window.clearTimeout(blurTimer.current);
            blurTimer.current = null;
          }
          setQuery('');
          setOpen(true);
        }}
        onBlur={() => {
          blurTimer.current = window.setTimeout(() => {
            setOpen(false);
            blurTimer.current = null;
          }, 150);
        }}
        onChange={(e) => {
          const v = e.target.value;
          if (!hasList) {
            onChange(v);
            return;
          }
          setOpen(true);
          setQuery(v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (filtered.length) {
              onChange(filtered[0]);
              setOpen(false);
              setQuery('');
            } else if (q) {
              onChange(query.trim());
              setOpen(false);
              setQuery('');
            }
          } else if (e.key === 'Escape') {
            setOpen(false);
            setQuery('');
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'ArrowDown' && showMenu) {
            e.preventDefault();
            (e.currentTarget.parentElement?.querySelector('.model-option') as HTMLElement | null)?.focus();
          }
        }}
      />
      {showMenu && (
        <div className="model-menu" role="listbox">
          {filtered.length === 0 && (
            <div className="model-empty">no match — press enter to use “{query.trim()}”</div>
          )}
          {filtered.map((m) => (
            <button
              type="button"
              key={m}
              role="option"
              aria-selected={m === value}
              className={`model-option ${m === value ? 'selected' : ''}`}
              title={m}
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(m);
                setOpen(false);
                setQuery('');
              }}
            >
              <span className="model-option-name">{m}</span>
              {m === value && <Check size={12} strokeWidth={2} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */
function SettingsOverlay() {
  const { setProvider, setProviderConfig, closeSettings } = useStoreActions();
  const { provider, providers } = useUI();
  const def = getProvider(provider);
  const cfg: ProviderConfig = providers[provider] ?? {};
  const ready = providerReadiness(provider, cfg);
  const wire = providerWire(def, cfg);

  const [models, setModels] = useState<string[]>([]);
  const [conn, setConn] = useState<'idle' | 'checking' | 'connected' | 'error'>('idle');
  const [connError, setConnError] = useState('');
  const [verified, setVerified] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyNote, setVerifyNote] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [nonce, setNonce] = useState(0);
  const reqRef = useRef(0);

  const base = resolveBase(def, cfg);
  const key = (cfg?.apiKey ?? '').trim();
  const canCheck = !!base && (!!def.keyOptional || !!key);
  const model = resolveModel(def, cfg);
  const patch = (p: Partial<ProviderConfig>) => setProviderConfig(provider, p);

  // reset panel state when switching providers
  useEffect(() => {
    setModels([]);
    setConn('idle');
    setConnError('');
    setVerified(false);
    setVerifying(false);
    setVerifyNote('');
    setShowKey(false);
  }, [provider]);

  // auto-connect: instant from cache when possible; key verification never blocks
  const sig = `${provider}|${wire}|${base}|${key}|${nonce}`;
  useEffect(() => {
    if (!canCheck) {
      setConn('idle');
      setConnError('');
      setModels([]);
      setVerified(false);
      setVerifying(false);
      setVerifyNote('');
      return;
    }
    const req = ++reqRef.current;
    const ctrl = new AbortController();
    const cfgNow = useStore.getState().ui.providers[provider] ?? {};
    const cached = getCachedModels(provider, cfgNow);
    setConnError('');
    setVerifyNote('');
    setVerified(false);
    setVerifying(false);
    if (cached.length) {
      setModels(cached);
      setConn('connected');
    } else {
      setModels([]);
      setConn('checking');
    }

    const timer = window.setTimeout(async () => {
      try {
        const seen = await isKeyVerified(provider, cfgNow);
        if (req !== reqRef.current || ctrl.signal.aborted) return;
        if (seen) setVerified(true);

        // 1. Live model list (instant cache already shown above).
        let list: string[] | null = null;
        try {
          list = await listModels(provider, cfgNow, ctrl.signal);
        } catch (e) {
          if (req !== reqRef.current || ctrl.signal.aborted) return;
          if (!cached.length) {
            setModels([]);
            setConn('error');
            setConnError(e instanceof Error ? e.message : 'connection failed');
            return;
          }
          // stale cache is still usable; keep going (verification is what matters)
        }
        if (req !== reqRef.current || ctrl.signal.aborted) return;
        if (list) {
          setModels(list);
          setConn('connected');
          // auto-pick a conversational model if none is chosen or the saved one is gone
          const cur = (useStore.getState().ui.providers[provider]?.model ?? '').trim();
          if (list.length && (!cur || !list.includes(cur))) {
            const next = pickDefaultModel(list);
            if (next && next !== cur) setProviderConfig(provider, { model: next });
          }
        }
        if (!def.verifyKey) {
          setVerifying(false);
          return;
        }
        if (seen) {
          // already verified this exact key + endpoint before: no ping needed
          setVerified(true);
          return;
        }

        // 2. Fresh/changed key: verify in the background with a timeout.
        setVerifying(true);
        const vctrl = new AbortController();
        const onOuterAbort = () => vctrl.abort();
        ctrl.signal.addEventListener('abort', onOuterAbort, { once: true });
        try {
          const outcome = await verifyProviderKey(
            provider,
            cfgNow,
            list ?? cached,
            vctrl.signal,
          );
          if (req !== reqRef.current || ctrl.signal.aborted) return;
          if (outcome.status === 'ok') {
            setVerified(true);
            setVerifyNote('');
          } else {
            setVerifyNote(outcome.message);
          }
        } catch (e) {
          if (req !== reqRef.current || ctrl.signal.aborted) return;
          const status = (e as { status?: number })?.status;
          if (status === 401 || status === 403) {
            setConn('error');
            setConnError(e instanceof Error ? e.message : 'invalid API key');
            setVerified(false);
          } else {
            setVerifyNote(e instanceof Error ? e.message : 'could not verify key');
          }
        } finally {
          ctrl.signal.removeEventListener('abort', onOuterAbort);
          if (req === reqRef.current) setVerifying(false);
        }
      } catch (e) {
        if (req !== reqRef.current || ctrl.signal.aborted) return;
        setModels([]);
        setConn('error');
        setConnError(e instanceof Error ? e.message : 'connection failed');
      }
    }, cached.length ? 120 : 480);

    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, canCheck]);

  const statusClass = !canCheck
    ? 'idle'
    : conn === 'connected'
      ? 'ok'
      : conn === 'error'
        ? 'err'
        : 'checking';
  const statusText = !canCheck
    ? def.keyOptional
      ? 'enter a base URL to connect'
      : 'paste your key to connect — models load automatically'
    : conn === 'connected'
      ? models.length
        ? `connected${verified ? ' — key verified' : ''} — ${chatModels(models).length} chat models available${model ? ` · using ${model}` : ''}`
        : `connected${verified ? ' — key verified' : ''} — no models listed, type a model id below`
      : conn === 'error'
        ? connError
        : 'connecting…';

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
              bring your own key or endpoint — keys already set up in opencode or your environment
              are imported automatically; everything is encrypted on this device and sent nowhere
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
                <a className="settings-link" href={def.keyUrl} target="_blank" rel="noreferrer">
                  get a key <ExternalLink size={11} strokeWidth={1.75} />
                </a>
              )}
            </div>

            <div className={`conn conn-${statusClass}`}>
              <span className="conn-dot" />
              <span className="conn-text">{statusText}</span>
              {canCheck && (
                <button
                  type="button"
                  className="conn-retry"
                  onClick={() => setNonce((n) => n + 1)}
                  title="recheck connection"
                >
                  <RefreshCw
                    size={11}
                    strokeWidth={1.75}
                    className={conn === 'checking' || verifying ? 'spin' : ''}
                  />
                </button>
              )}
            </div>
            {conn === 'connected' && (verifying || verifyNote) && (
              <div className="conn-note">
                {verifying ? 'checking key in the background — you can keep going' : verifyNote}
              </div>
            )}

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
                api key {def.keyOptional ? '— optional' : ''} —{' '}
                {cfg.keySource
                  ? `imported from ${cfg.keySource} · encrypted on this device`
                  : 'stored encrypted on this device only'}
              </label>
              <div className="settings-key-row">
                <input
                  className="settings-input"
                  type={showKey ? 'text' : 'password'}
                  value={cfg.apiKey ?? ''}
                  onChange={(e) => patch({ apiKey: e.target.value })}
                  placeholder={def.keyOptional ? 'not required' : 'paste your key…'}
                  spellCheck={false}
                  autoComplete="off"
                />
                <button type="button" className="mini-btn" onClick={() => setShowKey((v) => !v)}>
                  {showKey ? 'hide' : 'show'}
                </button>
              </div>
            </div>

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
              <label className="settings-label">model</label>
              <ModelPicker models={models} value={cfg.model ?? ''} onChange={(v) => patch({ model: v })} />
              <p className="settings-hint">
                {conn === 'connected' && models.length > 0
                  ? `${chatModels(models).length} chat models${models.length !== chatModels(models).length ? ` of ${models.length}` : ''} — click to pick, or type to filter. A sensible default is chosen automatically.`
                  : models.length === 0 && conn !== 'connected'
                    ? `your key is checked and models are loaded as soon as you paste it${def.modelsHint.length ? ` — e.g. ${def.modelsHint[0]}` : ''}.`
                    : 'click the field to browse models, or type any model id.'}
              </p>
            </div>

            <div className="settings-foot">
              <span className={`settings-state ${ready.ready ? 'ok' : ''}`}>
                {ready.ready
                  ? 'ready — encrypted & saved on this device'
                  : 'encrypted & saved automatically on this device'}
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
