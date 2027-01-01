import { useState } from 'react';
import {
  useStoreActions,
  useMessages,
  useActiveChat,
  useUI,
} from '../core/store';
import { ai } from '../core/ai';
import { Send, StopCircle, Plus } from 'lucide-react';

export function Conversation() {
  const [input, setInput] = useState('');
  const messages = useMessages();
  const ui = useUI();
  const activeChat = useActiveChat();
  const {
    addUserMessage,
    addAssistantMessage,
    setGenerating,
    setAbortController,
  } = useStoreActions();

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || !activeChat) return;
    const text = input;
    setInput('');
    addUserMessage(text);
    setGenerating(true);

    const ctrl = new AbortController();
    setAbortController(ctrl);

    await ai.stream({
      chat: activeChat,
      selectedBlockId: ui.selectedBlockId,
      apiKey: ui.apiKey,
      provider: ui.provider,
      onOp: (ops) => {
        addAssistantMessage('', ops);
      },
      onContent: () => {},
      onComplete: () => {
        setGenerating(false);
        setAbortController(null);
      },
      onError: (err) => {
        addAssistantMessage(`Error: ${err}`);
        setGenerating(false);
        setAbortController(null);
      },
      abort: ctrl.signal,
    });
  };

  const handleInterrupt = () => {
    ai.abort();
    setAbortController(null);
    setGenerating(false);
  };

  return (
    <div className="conversation-pane">
      <div className="conv-header">
        <div className="conv-title">Conversation</div>
        <div className="flex items-center gap-2">
          <button className="btn-icon" title="New conversation">
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="conversation-scroll">
        {messages.length === 0 && (
          <div className="conversation-empty">
            Select a passage and attach a vector to begin.
          </div>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`message ${m.role === 'user' ? 'message.user' : 'message.ai'}`}
          >
            <div className="message-meta">
              {m.role === 'user' ? 'user' : 'theta'} &nbsp;·&nbsp; {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
            <div className="message-content">{m.content}</div>
            {m.role === 'assistant' && m.ops && m.ops.length > 0 && (
              <div className="message-ops">
                {m.ops.map((o) => (
                  <span key={o.id} className="op-tag">{o.kind}</span>
                ))}
              </div>
            )}
          </div>
        ))}
        {ui.isGenerating && (
          <div className="message message.ai">
            <div className="message-content streaming-indicator">
              <span className="dot"></span>
              <span className="dot"></span>
              <span className="dot"></span>
              Drafting…
            </div>
          </div>
        )}
      </div>

      <div className="conversation-input">
        <form onSubmit={handleSend} className="input-wrapper">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Say what you think…"
            className="message-input"
            rows={1}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend(e as any);
              }
            }}
          />
          {ui.isGenerating ? (
            <button
              type="button"
              onClick={handleInterrupt}
              className="interrupt-button"
              title="Interrupt"
            >
              <StopCircle className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="send-button"
            >
              <Send className="h-4 w-4" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
