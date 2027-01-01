import { useEffect, useRef, useState } from 'react';
import { useStoreActions, useMessages, useActiveChat, useUI } from '../core/store';
import { ai } from '../core/ai';
import {
  getProvider,
  providerReadiness,
  resolveModel,
  listModels,
  pickDefaultModel,
} from '../core/providers';
import { ThetaLogo } from './ThetaLogo';
import { ArrowUp, Square } from 'lucide-react';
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

export function Conversation() {
  const [input, setInput] = useState('');
  const messages = useMessages();
  const ui = useUI();
  const activeChat = useActiveChat();
  const {
    addUserMessage,
    beginAssistantMessage,
    appendAssistantContent,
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

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, ui.isGenerating]);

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
    const ctrl = new AbortController();
    setAbortController(ctrl);

    await ai.stream({
      chat: activeChat,
      selectedBlockId: ui.selectedBlockId,
      prompt: text,
      providerId: ui.provider,
      config: cfg,
      onOp: (ops) => attachAssistantOps(ops),
      onContent: (chunk) => appendAssistantContent(chunk),
      onComplete: () => {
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
          <button
            type="button"
            className={`conv-model ${readiness.ready ? '' : 'warn'}`}
            onClick={openSettings}
            title="change provider or model in settings"
          >
            {providerShort} · {activeModel || 'not set'}
          </button>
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
          messages.map((m: Message) =>
            m.role === 'user' ? (
              <div key={m.id} className="msg msg-user">
                <div className="msg-user-bubble">{m.content}</div>
              </div>
            ) : (
              <div key={m.id} className="msg msg-assistant">
                <div className="msg-author">
                  <ThetaLogo size={13} />
                  <span>theta</span>
                </div>
                <div className="msg-body">
                  {m.content ? (
                    renderMessage(m.content)
                  ) : ui.isGenerating ? (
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
            ),
          )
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
