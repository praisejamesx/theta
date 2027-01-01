import type { Op, Chat } from './types';
import { insertOp, newBlock } from './ops';

export type AIProvider = 'mock' | 'openai' | 'anthropic';

export interface AIContext {
  chat: Chat;
  selectedBlockId: string | null;
  prompt?: string;
  apiKey: string;
  provider: AIProvider;
  onOp: (ops: Op[]) => void;
  onContent: (text: string) => void;
  onComplete: () => void;
  onError: (err: string) => void;
  abort: AbortSignal | null;
}

function truncate(s: string, n: number): string {
  const clean = s.replace(/\s+/g, ' ').trim();
  return clean.length > n ? clean.slice(0, n - 1).trimEnd() + '…' : clean;
}

export class AIService {
  private controller: AbortController | null = null;

  abort() {
    this.controller?.abort();
    this.controller = null;
  }

  async stream(context: AIContext): Promise<void> {
    this.controller = new AbortController();
    context.abort = this.controller.signal;

    try {
      if (context.provider === 'mock') {
        await this.runMock(context);
      } else if (context.provider === 'openai') {
        await this.runOpenAI(context);
      } else if (context.provider === 'anthropic') {
        await this.runAnthropic(context);
      }
    } catch (err) {
      if (this.controller?.signal.aborted) return;
      context.onError(err instanceof Error ? err.message : 'AI error');
    } finally {
      context.onComplete();
      this.controller = null;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Mock provider — works immediately with no API key                  */
  /* ------------------------------------------------------------------ */
  private async runMock(ctx: AIContext): Promise<void> {
    const { chat, selectedBlockId, onContent, onOp } = ctx;
    const prompt = (ctx.prompt ?? '').trim();
    const lower = prompt.toLowerCase();

    const vectors = chat.vectors;
    const selected = selectedBlockId
      ? chat.blocks.find((b) => b.id === selectedBlockId)
      : null;

    const ops: Op[] = [];
    let reply = '';

    const hasObjection = vectors.some((v) => v.type === 'objection');
    const hasQuestion = vectors.some((v) => v.type === 'question');
    const hasAlternative = vectors.some((v) => v.type === 'alternative');
    const hasPreserve = vectors.some((v) => v.type === 'preserve');

    if (/^(hi|hello|hey)\b/.test(lower)) {
      reply =
        'Ready when you are. Select a passage to attach a vector — preserve it, object to it, ask a question, explore an alternative — or just tell me what to draft.';
    } else if (/draft|write|continue|expand|paragraph/i.test(lower)) {
      const seed = selected?.text?.trim();
      const block = newBlock(
        seed
          ? `Building on “${truncate(seed, 70)}”, this direction opens a second layer: state the claim plainly, ground it in one concrete example, then return to the central question.`
          : 'A draft to shape: begin with the claim, ground it in a concrete example, and close by returning to the question that started it.',
        'paragraph',
      );
      ops.push(insertOp(block, selected?.id));
      reply = seed
        ? 'I drafted a new paragraph beneath the selected passage and left your sentence untouched. Tell me what to keep, cut, or sharpen.'
        : 'I added a draft paragraph at the end of the document. Tell me what to keep, cut, or sharpen.';
    } else if (/heading|title/i.test(lower)) {
      const block = newBlock('A new heading', 'h2');
      ops.push(insertOp(block, selected?.id));
      reply = 'Added a heading beneath the selected passage. Rename it inline whenever you like.';
    } else if (hasPreserve && selected) {
      reply =
        'Understood — that passage is preserved. I will not touch it unless you explicitly ask me to.';
    } else if (hasObjection && selected) {
      reply = `I see the objection on “${truncate(selected.text, 56)}”. I'll examine the concern rather than rewrite the sentence: is the problem the claim, the tone, or the evidence?`;
    } else if (hasQuestion && selected) {
      reply =
        "That question is attached to the passage. I don't have evidence for a confident answer yet — would you like me to explore an alternative or attach a reference?";
    } else if (hasAlternative && selected) {
      const altBlock = newBlock(
        `Alternative direction — ${truncate(selected.text, 60)}`,
        'paragraph',
      );
      ops.push(insertOp(altBlock, selected.id));
      reply =
        'I drafted an alternative beneath the original. Your sentence stays intact; compare the two and keep whichever is stronger.';
    } else if (prompt) {
      const where = selected
        ? `the selected passage “${truncate(selected.text, 48)}”`
        : 'the current draft';
      reply = `I'm with you. Looking at ${where} — tell me what to change first (tighten, restructure, add evidence), or attach a vector to a passage and I'll follow its direction.`;
    } else {
      reply =
        'Ready. Select a passage to attach a vector, or tell me what to draft.';
    }

    for (const ch of reply) {
      if (this.controller?.signal.aborted) return;
      onContent(ch);
      await new Promise((r) => setTimeout(r, 9));
    }

    if (ops.length) {
      onOp(ops);
    }
  }

  /* ------------------------------------------------------------------ */
  /* OpenAI provider (real, requires API key)                           */
  /* ------------------------------------------------------------------ */
  private async runOpenAI(ctx: AIContext): Promise<void> {
    const { chat, prompt, apiKey, onContent, onOp, onError, abort } = ctx;
    const url = 'https://api.openai.com/v1/chat/completions';

    const systemPrompt = this.systemPrompt(chat);
    const messages = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: prompt?.trim() || 'Continue working with the draft.' },
    ];

    const tools = [
      {
        type: 'function' as const,
        function: {
          name: 'apply_ops',
          description:
            'Apply structured operations to the working document. Never rewrite the whole document. Use insert/replace/delete/move/annotate. Respect preserve vectors.',
          parameters: {
            type: 'object',
            properties: {
              ops: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    kind: {
                      type: 'string',
                      enum: ['insert', 'replace', 'delete', 'move', 'annotate', 'preserve'],
                    },
                    blockId: { type: 'string' },
                    text: { type: 'string' },
                    blockType: { type: 'string' },
                    at: { type: 'string' },
                    to: { type: 'string' },
                    vector: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        type: {
                          type: 'string',
                          enum: [
                            'thought',
                            'objection',
                            'question',
                            'alternative',
                            'reference',
                            'preserve',
                          ],
                        },
                        targetBlockId: { type: 'string' },
                        content: { type: 'string' },
                        source: { type: 'object' },
                      },
                      required: ['id', 'type', 'targetBlockId', 'content'],
                    },
                  },
                  required: ['kind'],
                },
              },
            },
            required: ['ops'],
          },
        },
      },
    ];

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages,
        tools,
        tool_choice: 'auto',
        stream: true,
        temperature: 0.4,
      }),
      signal: abort,
    });

    if (!res.ok) {
      const txt = await res.text();
      onError(`OpenAI ${res.status}: ${txt}`);
      return;
    }

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let toolArgs = '';
    let inTool = false;

    while (true) {
      if (abort?.aborted) return;
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop()!;

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6);
        if (data === '[DONE]') continue;
        try {
          const evt = JSON.parse(data);
          const delta = evt.choices?.[0]?.delta;
          if (!delta) continue;
          if (delta.content) {
            onContent(delta.content);
          }
          if (delta.tool_calls) {
            for (const tc of delta.tool_calls) {
              if (tc.function?.name === 'apply_ops') {
                inTool = true;
                toolArgs += tc.function.arguments ?? '';
              }
            }
          }
        } catch {
          // ignore parse errors on partial lines
        }
      }
    }

    if (inTool && toolArgs) {
      try {
        const parsed = JSON.parse(toolArgs);
        const ops = (parsed.ops ?? []).map((o: any) => {
          const op: Op = {
            ...o,
            id: o.id ?? `op_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            timestamp: Date.now(),
          };
          if (op.kind === 'insert' && !op.block && typeof op.text === 'string') {
            op.block = newBlock(op.text, (op.blockType as any) || 'paragraph');
          }
          return op;
        });
        onOp(ops);
      } catch {
        onError('AI returned malformed document operations.');
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Anthropic provider (real, requires API key)                        */
  /* ------------------------------------------------------------------ */
  private async runAnthropic(ctx: AIContext): Promise<void> {
    const { chat, prompt, apiKey, onContent, onError, abort } = ctx;
    const url = 'https://api.anthropic.com/v1/messages';

    const systemPrompt = this.systemPrompt(chat);

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-3-5-haiku-latest',
        system: systemPrompt,
        messages: [{ role: 'user', content: prompt?.trim() || 'Continue working with the draft.' }],
        stream: true,
        temperature: 0.4,
        max_tokens: 2000,
      }),
      signal: abort,
    });

    if (!res.ok) {
      const txt = await res.text();
      onError(`Anthropic ${res.status}: ${txt}`);
      return;
    }

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      if (abort?.aborted) return;
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop()!;

      for (const line of lines) {
        if (!line.startsWith('data: ')) continue;
        const data = line.slice(6);
        if (data === '[DONE]') continue;
        try {
          const evt = JSON.parse(data);
          if (evt.type === 'content_block_delta' && evt.delta?.type === 'text_delta') {
            onContent(evt.delta.text);
          }
        } catch {
          // ignore partial
        }
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Helpers                                                            */
  /* ------------------------------------------------------------------ */
  private systemPrompt(chat: Chat): string {
    const blocksText = chat.blocks
      .map((b, i) => `[${i + 1}] (${b.type}, id=${b.id}) ${b.text}`)
      .join('\n');
    const vectors = chat.vectors
      .map((v) => {
        const block = chat.blocks.find((b) => b.id === v.targetBlockId);
        return `- [${v.type}] on "${truncate(block?.text ?? '', 80)}" (block ${v.targetBlockId}): ${v.content || '(no note)'}${v.excerpt ? ` · excerpt: "${v.excerpt}"` : ''}`;
      })
      .join('\n');

    return `You are theta, a writing and thinking partner inside a structured document.

PRINCIPLES:
1. Never rewrite the entire document. Make precise edits through apply_ops: insert, replace, delete, move, preserve, annotate.
2. If a passage has a "preserve" vector, do NOT change it unless the user explicitly overrides it.
3. If a passage has an "objection" vector, investigate the objection — don't casually rewrite.
4. If a passage has a "question" vector, acknowledge uncertainty and offer to explore or find a source.
5. If a passage has an "alternative" vector, develop it as a new block alongside the original; preserve the original.
6. Reference block ids when editing. For replace use blockId + text. For insert use at=blockId to insert after it (omit to append), and include block {id, type, text, vectors, createdAt, updatedAt} or text + blockType.

CURRENT DOCUMENT:
${blocksText || '(empty)'}

VECTORS:
${vectors || '(none)'}`;
  }
}

export const ai = new AIService();
