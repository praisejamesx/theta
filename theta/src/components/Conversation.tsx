import { useEffect, useRef, useState } from 'react';
import { useStoreActions, useMessages, useActiveChat, useUI } from '../core/store';
import { ai } from '../core/ai';
import {
  PROVIDERS,
  PROVIDER_GROUPS,
  getProvider,
  providerReadiness,
  resolveBase,
  resolveModel,
  listModels,
  pickDefaultModel,
  getCachedModels,
  chatModels,
} from '../core/providers';
import { useStore } from '../core/store';
import { ThetaLogo } from './ThetaLogo';
import {
  ArrowUp,
  Square,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import type { Message, Op } from '../core/types';

const SUGGESTIONS = [
  'Draft an opening paragraph',
  'Add a heading for the next section',
  'Continue the thought',
];

function opLabel(kind: Op['kind']): string {
  switch (kind) {
    case 'insert':
      return 'added passage';
    case 'replace':
      return 'revised passage';
    case 'delete':
      return 'removed passage';
    case 'move':
      return 'moved passage';
    case 'setVector':
    case 'annotate':
      return 'attached vector';
    case 'removeVector':
      return 'removed vector';
    case 'preserve':
      return 'preserved';
    default:
      return kind;
  }
}

function inline(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = pattern.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) out.push(<strong key={k++}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith('`')) out.push(<code key={k++}>{tok.slice(1, -1)}</code>);
    else out.push(<em key={k++}>{tok.slice(1, -1)}</em>);
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function renderMessage(content: string): React.ReactNode {
  const blocks = content.trim().split(/\n{2,}/);
  return blocks.map((b, i) => {
    const lines = b.split('\n');
    if (lines.length > 1 && lines.every((l) => /^\s*[-*]\s+/.test(l))) {
      return (
        <ul key={i}>
          {lines.map((l, j) => (
            <li key={j}>{inline(l.replace(/^\s*[-*]\s+/, ''))}</li>
          ))}
        </ul>
      );
    }
    return <p key={i}>{inline(b)}</p>;
  });
}

function formatThoughtTime(ms?: number): string {
  if (!ms || ms < 50) return '';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 10000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.round(ms / 1000)}s`;
}

function ThinkingBlock({
  text,
  ms,
  live,
  contentStarted,
}: {
  text: string;
  ms?: number;
  live: boolean;
  contentStarted: boolean;
}) {
  const [open, setOpen] = useState(live && !contentStarted);
  useEffect(() => {
    if (live) setOpen(!contentStarted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, contentStarted]);
  const label = live
    ? contentStarted
      ? 'thought'
      : 'thinking…'
    : ms
      ? `thought for ${formatThoughtTime(ms)}`
      : 'thinking';
  return (
    <div className={`msg-think ${live ? 'is-live' : ''}`}>
      <button
        type="button"
        className="msg-think-head"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <Brain size={11} strokeWidth={1.8} />
        <span>{label}</span>
        {live && <span className="msg-think-pulse" />}
        <ChevronRight size={11} strokeWidth={2} className={`msg-think-chev ${open ? 'open' : ''}`} />
      </button>
      {open && <div className="msg-think-body">{text}</div>}
    </div>
  );
}

/* Quick provider + model switcher, anchored to the header chip. */
function ModelSwitcher({ onClose }: { onClose: () => void }) {
  const ui = useUI();
  const { setProvider, setProviderConfig, openSettings } = useStoreActions();
  const provider = ui.provider;
  const providerCfg = ui.providers[provider];
  const def = getProvider(provider);
  const readiness = providerReadiness(provider, providerCfg);
  const key = (providerCfg?.apiKey ?? '').trim();
  const canList = !!resolveBase(def, providerCfg) && (!!def.keyOptional || !!key);
  const currentModel = (providerCfg?.model ?? '').trim();

  const [models, setModels] = useState<string[]>(() => getCachedModels(provider, providerCfg));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setQuery('');
    setError('');
    const cached = getCachedModels(provider, providerCfg);
    setModels(cached);
    if (!canList) {
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(cached.length === 0);
    (async () => {
      try {
        const list = await listModels(provider, providerCfg, ctrl.signal);
        if (ctrl.signal.aborted) return;
        setModels(list);
        setError('');
        const cur = (useStore.getState().ui.providers[provider]?.model ?? '').trim();
        if (list.length && (!cur || !list.includes(cur))) {
          const next = pickDefaultModel(list);
          if (next && next !== cur) setProviderConfig(provider, { model: next });
        }
      } catch (e) {
        if (ctrl.signal.aborted) return;
        if (!cached.length) setError(e instanceof Error ? e.message : 'could not load models');
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    })();
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, providerCfg?.baseUrl, providerCfg?.apiKey, providerCfg?.wire, canList]);

  useEffect(() => {
    const t = window.setTimeout(() => searchRef.current?.focus(), 40);
    return () => window.clearTimeout(t);
  }, [provider]);

  const list = chatModels(models);
  const ranked = [...list].sort((a, b) => {
    const af = /:free\b/.test(a) ? 0 : 1;
    const bf = /:free\b/.test(b) ? 0 : 1;
    if (af !== bf) return af - bf;
    return a.localeCompare(b);
  });
  const q = query.trim().toLowerCase();
  const filtered = (q ? ranked.filter((m) => m.toLowerCase().includes(q)) : ranked).slice(0, 200);

  return (
    <div className="model-pop" role="dialog" aria-label="switch provider or model">
      <div className="model-pop-top">
        <span className="model-pop-label">provider</span>
        <select
          className="model-pop-provider"
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
        >
          {PROVIDER_GROUPS.map((g) => (
            <optgroup key={g.key} label={g.label}>
              {PROVIDERS.filter((p) => p.group === g.key).map((p) => {
                const r = providerReadiness(p.id, ui.providers[p.id]);
                return (
                  <option key={p.id} value={p.id}>
                    {p.label}
                    {r.ready ? ' ✓' : ''}
                  </option>
                );
              })}
            </optgroup>
          ))}
        </select>
      </div>

      {canList ? (
        <>
          <input
            ref={searchRef}
            className="model-pop-search"
            value={query}
            spellCheck={false}
            autoComplete="off"
            placeholder={list.length ? `search ${list.length} models…` : 'search or type a model id…'}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const pick = filtered[0] || query.trim();
                if (pick) {
                  setProviderConfig(provider, { model: pick });
                  onClose();
                }
              } else if (e.key === 'Escape') {
                e.stopPropagation();
                onClose();
              }
            }}
          />
          <div className="model-pop-list">
            {loading && <div className="model-pop-note">loading models…</div>}
            {!loading && error && <div className="model-pop-note err">{error}</div>}
            {!loading && !error && filtered.length === 0 && (
              <div className="model-pop-note">
                {query.trim()
                  ? `no match — press enter to use “${query.trim()}”`
                  : 'no models listed — type a model id above'}
              </div>
            )}
            {filtered.map((m) => (
              <button
                type="button"
                key={m}
                title={m}
                className={`model-pop-option ${m === currentModel ? 'selected' : ''}`}
                onClick={() => {
                  setProviderConfig(provider, { model: m });
                  onClose();
                }}
              >
                <span className="model-pop-name">{m}</span>
                {m === currentModel && <Check size={12} strokeWidth={2} />}
              </button>
            ))}
          </div>
          <div className="model-pop-foot">
            {providerCfg?.keySource && (
              <span className="model-pop-source">key from {providerCfg.keySource}</span>
            )}
            <button
              type="button"
              className="model-pop-settings"
              onClick={() => {
                onClose();
                openSettings();
              }}
            >
              provider settings →
            </button>
          </div>
        </>
      ) : (
        <div className="model-pop-empty">
          <div className="model-pop-note">
            {readiness.missing === 'apiKey'
              ? `${def.label} needs a key`
              : 'set a base URL first'}
          </div>
          <button
            type="button"
            className="model-pop-settings"
            onClick={() => {
              onClose();
              openSettings();
            }}
          >
            connect provider →
          </button>
        </div>
      )}
    </div>
  );
}

export function Conversation() {
  const [input, setInput] = useState('');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const messages = useMessages();
  const ui = useUI();
  const activeChat = useActiveChat();
  const {
    addUserMessage,
    beginAssistantMessage,
    appendAssistantContent,
    appendAssistantThinking,
    setAssistantThinkingMs,
    attachAssistantOps,
    setGenerating,
    setAbortController,
    save,
    openSettings,
    setProviderConfig,
  } = useStoreActions();

  const providerDef = getProvider(ui.provider);
  const providerCfg = ui.providers[ui.provider];
  const readiness = providerReadiness(ui.provider, providerCfg);
  const activeModel = resolveModel(providerDef, providerCfg);
  const providerShort =
    providerDef.id === 'custom' ? 'custom' : providerDef.label.split(/[\s·]/)[0].toLowerCase();

  const taRef = useRef<HTMLTextAreaElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const switcherWrapRef = useRef<HTMLDivElement>(null);
  const thinkStartRef = useRef(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, ui.isGenerating]);

  useEffect(() => {
    if (!switcherOpen) return;
    const onDown = (e: MouseEvent) => {
      if (switcherWrapRef.current && !switcherWrapRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSwitcherOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [switcherOpen]);

  useEffect(() => {
    const el = taRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(150, el.scrollHeight) + 'px';
    }
  }, [input]);

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || !activeChat || ui.isGenerating) return;
    let cfg = providerCfg;
    let ready = readiness.ready;
    if (!ready && readiness.missing === 'model') {
      // Key is present but no model chosen yet — pick one from the live list.
      try {
        const list = await listModels(ui.provider, cfg);
        const picked = pickDefaultModel(list);
        if (picked) {
          setProviderConfig(ui.provider, { model: picked });
          cfg = { ...(cfg ?? {}), model: picked };
          ready = true;
        }
      } catch {
        /* fall through to settings, where the error is shown */
      }
    }
    if (!ready) {
      openSettings();
      return;
    }
    setInput('');
    addUserMessage(text);
    beginAssistantMessage();
    setGenerating(true);
    thinkStartRef.current = 0;
    const ctrl = new AbortController();
    setAbortController(ctrl);

    await ai.stream({
      chat: activeChat,
      selectedBlockId: ui.selectedBlockId,
      prompt: text,
      providerId: ui.provider,
      config: cfg,
      steeringWeights: ui.steeringWeights,
      onOp: (ops) => attachAssistantOps(ops),
      onContent: (chunk) => appendAssistantContent(chunk),
      onThinking: (chunk) => {
        if (!thinkStartRef.current) thinkStartRef.current = Date.now();
        appendAssistantThinking(chunk);
      },
      onComplete: () => {
        if (thinkStartRef.current) {
          setAssistantThinkingMs(Date.now() - thinkStartRef.current);
          thinkStartRef.current = 0;
        }
        setGenerating(false);
        setAbortController(null);
        void save();
      },
      onError: (err) => {
        appendAssistantContent(`\n\n[${err}]`);
      },
    });
  };

  const stop = () => {
    ai.abort();
    setAbortController(null);
    setGenerating(false);
  };

  const docTitle =
    activeChat?.title && activeChat.title !== 'untitled' ? activeChat.title : 'untitled';

  return (
    <>
      <div className="conv-head">
        <div className="conv-head-title">
          <ThetaLogo size={15} />
          <span>theta</span>
        </div>
        <div className="conv-head-right">
          {ui.isGenerating && <span className="conv-status busy">thinking</span>}
          <div className="conv-model-wrap" ref={switcherWrapRef}>
            <button
              type="button"
              className={`conv-model ${readiness.ready ? '' : 'warn'}`}
              onClick={() => {
                if (!readiness.ready && readiness.missing !== 'model') {
                  setSwitcherOpen(false);
                  openSettings();
                } else {
                  setSwitcherOpen((v) => !v);
                }
              }}
              title="switch provider or model"
              aria-expanded={switcherOpen}
            >
              <span className="conv-model-text">
                {providerShort} · {activeModel || 'not set'}
              </span>
              <ChevronDown size={11} strokeWidth={2} className="conv-model-chev" />
            </button>
            {switcherOpen && <ModelSwitcher onClose={() => setSwitcherOpen(false)} />}
          </div>
        </div>
      </div>

      <div className="conv-scroll" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="conv-empty">
            <ThetaLogo size={30} />
            <div className="conv-empty-title">What are we writing?</div>
            <div className="conv-empty-sub">
              Select text in the document to attach a vector — preserve, object, question,
              explore — or ask theta to draft with you.
            </div>
            {!readiness.ready && (
              <button type="button" className="conv-setup" onClick={openSettings}>
                <span>
                  connect a model — {readiness.missing === 'apiKey' ? `add your key for ${providerDef.label}` : readiness.missing === 'model' ? `choose a model for ${providerDef.label}` : 'set an endpoint'}
                </span>
                <span className="conv-setup-cta">configure →</span>
              </button>
            )}
            <div className="conv-suggests">
              {SUGGESTIONS.map((s) => (
                <button key={s} className="suggest" onClick={() => void send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m: Message, i: number) => {
            if (m.role === 'user') {
              return (
                <div key={m.id} className="msg msg-user">
                  <div className="msg-user-bubble">{m.content}</div>
                </div>
              );
            }
            const live = ui.isGenerating && i === messages.length - 1;
            return (
              <div key={m.id} className={`msg msg-assistant ${live ? 'is-live' : ''}`}>
                <div className="msg-author">
                  <ThetaLogo size={13} />
                  <span>theta</span>
                </div>
                {m.thinking ? (
                  <ThinkingBlock
                    text={m.thinking}
                    ms={m.thinkingMs}
                    live={live}
                    contentStarted={!!m.content}
                  />
                ) : null}
                <div className="msg-body">
                  {m.content ? (
                    renderMessage(m.content)
                  ) : live ? (
                    <span className="typing">
                      <span />
                      <span />
                      <span />
                    </span>
                  ) : m.ops && m.ops.length > 0 ? (
                    <span className="msg-op-note">Updated the document.</span>
                  ) : null}
                </div>
                {m.ops && m.ops.length > 0 && (
                  <div className="msg-ops">
                    {m.ops.map((o, i) => (
                      <span key={`${o.id ?? 'op'}-${i}`} className="op-tag">
                        {opLabel(o.kind)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="conv-composer">
        <div className="composer-box">
          <textarea
            ref={taRef}
            className="composer-input"
            rows={1}
            value={input}
            placeholder="Message theta…"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <div className="composer-row">
            <span className="composer-hint">
              {readiness.ready ? `${docTitle} · enter to send` : `${providerShort} not connected`}
            </span>
            {ui.isGenerating ? (
              <button className="stop-btn" onClick={stop} title="Stop">
                <Square size={9} fill="currentColor" />
              </button>
            ) : (
              <button
                className="send-btn"
                disabled={!input.trim()}
                onClick={() => void send()}
                title="Send"
              >
                <ArrowUp size={15} strokeWidth={2.2} />
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
