import { useState, useEffect, useRef } from 'react';
import {
  useStoreActions,
  useMessages,
  useActiveChat,
  useUI,
} from '../core/store';
import { ai } from '../core/ai';
import { Send, StopCircle, Paperclip } from 'lucide-react';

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
    attachVector,
  } = useStoreActions();
  const scrollRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, ui.isGenerating]);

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
      onContent: () => {
        // streamed content accumulates; we set final message on complete
      },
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
    <div className="flex-1 flex flex-col min-w-0 bg-white border-l border-line relative">
      <div className="flex-1 overflow-y-auto p-6" ref={scrollRef}>
        {messages.length === 0 && (
          <div className="text-center py-20 text-slate text-sm">
            Start a conversation. Select a passage in the document on the right
            and attach a vector to direct how I work with it.
          </div>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`mb-6 ${
              m.role === 'user' ? 'text-right' : 'text-left'
            }`}
          >
            <div
              className={`inline-block max-w-[80%] p-3 rounded-2xl text-sm leading-relaxed ${
                m.role === 'user'
                  ? 'bg-ink text-white rounded-tr-none'
                  : 'bg-mist text-ink rounded-tl-none border border-line'
              }`}
            >
              {m.content}
              {m.role === 'assistant' && m.ops && m.ops.length > 0 && (
                <div className="mt-2 text-[10px] text-slate uppercase tracking-wider flex gap-2">
                  {m.ops.map((o) => (
                    <span key={o.id} className="bg-white/60 border border-line px-1.5 py-0.5 rounded">
                      {o.kind}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
        {ui.isGenerating && (
          <div className="text-left">
            <div className="bg-mist text-ink p-3 rounded-2xl rounded-tl-none border border-line text-sm animate-pulse">
              Thinking / drafting…
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={handleSend}
        className="p-4 border-t border-line bg-white flex gap-2 items-end shrink-0"
      >
        <div className="flex-1 relative">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Say what you think — or select a passage first to direct me precisely…"
            className="w-full px-3 py-2 text-sm border border-line rounded-lg focus:outline-none focus:border-ink resize-none"
            rows={1}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend(e as any);
              }
            }}
          />
        </div>
        {ui.isGenerating ? (
          <button
            type="button"
            onClick={handleInterrupt}
            className="p-2.5 text-red-600 hover:bg-red-50 rounded-lg transition"
            title="Interrupt"
          >
            <StopCircle className="h-5 w-5" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            className="px-4 py-2.5 text-sm font-medium text-white bg-ink rounded-lg hover:bg-ink/90 disabled:opacity-50 disabled:cursor-not-allowed transition"
          >
            <Send className="h-4 w-4 mr-1.5" /> Send
          </button>
        )}
        <button
          type="button"
          onClick={() => attachVector('thought', 'pending', input)}
          className="p-2.5 text-slate hover:bg-mist rounded-lg transition hidden"
          title="Attach vector"
        >
          <Paperclip className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
