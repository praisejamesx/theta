import type { Op, Chat } from './types';
import { insertOp, newBlock, blocksToMarkdown } from './ops';

export type AIProvider = 'mock' | 'openai' | 'anthropic';

export interface AIContext {
  chat: Chat;
  selectedBlockId: string | null;
  apiKey: string;
  provider: AIProvider;
  onOp: (ops: Op[]) => void;
  onContent: (text: string) => void;
  onComplete: () => void;
  onError: (err: string) => void;
  abort: AbortSignal | null;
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
      context.onError(
        err instanceof Error ? err.message : 'AI error',
      );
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

    const userIntent = this.lastUserText(chat);
    const vectors = chat.vectors;
    const selected = selectedBlockId
      ? chat.blocks.find((b) => b.id === selectedBlockId)
      : null;

    const ops: Op[] = [];

    const hasObjection = vectors.some((v) => v.type === 'objection');
    const hasQuestion = vectors.some((v) => v.type === 'question');
    const hasAlternative = vectors.some((v) => v.type === 'alternative');
    const hasPreserve = vectors.some((v) => v.type === 'preserve');

    let reply = '';

    if (hasObjection && selected) {
      reply = `I hear your objection to this passage. Rather than rewrite it, let me examine the concern: "${selected.text}". What specifically feels off — the claim, the tone, or the evidence? I'll leave the sentence as-is until you tell me what to change.`;
    } else if (hasQuestion && selected) {
      reply = `That's a good question about this passage. I don't have enough evidence to answer it yet. Would you like me to explore it as an alternative, or look up a source? The current text stays untouched.`;
    } else if (hasAlternative && selected) {
      const altBlock = newBlock(
        `[Alternative] ${selected.text} — developed from your exploration vector.`,
        'paragraph',
      );
      ops.push(insertOp(altBlock, selected.id));
      reply = `I've drafted an alternative formulation below the original. The original is preserved; this is a parallel direction you can compare or discard.`;
    } else if (hasPreserve && selected) {
      reply = `Understood — I'll preserve that passage exactly as it is. I won't touch it unless you explicitly ask me to.`;
    } else if (userIntent) {
      reply = `I'm working with your draft. The current document has ${chat.blocks.length} blocks and ${vectors.length} vectors attached. Tell me what to adjust, and I'll make precise edits — insert, replace, delete, or move — rather than rewriting everything.`;
    } else {
      reply = `Hi. I'm ready to help you shape this work. Select a passage and attach a vector (preserve, object, question, explore, or reference), then tell me what to do.`;
    }

    // Stream the reply text
    for (const ch of reply) {
      if (this.controller?.signal.aborted) return;
      onContent(ch);
      await new Promise((r) => setTimeout(r, 12));
    }

    // Emit document ops
    if (ops.length) {
      onOp(ops);
    }
  }

  /* ------------------------------------------------------------------ */
  /* OpenAI provider (real, requires API key)                           */
  /* ------------------------------------------------------------------ */
  private async runOpenAI(ctx: AIContext): Promise<void> {
    const { chat, apiKey, onContent, onOp, onError, abort } = ctx;
    const url = 'https://api.openai.com/v1/chat/completions';

    const systemPrompt = this.systemPrompt(chat);
    const messages = [
      { role: 'system', content: systemPrompt },
      ...this.chatHistory(chat),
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
                      enum: [
                        'insert',
                        'replace',
                        'delete',
                        'move',
                        'annotate',
                        'preserve',
                      ],
                    },
                    blockId: { type: 'string' },
                    text: { type: 'string' },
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
        tool_choice: 'required',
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
        const ops = parsed.ops?.map((o: any) => ({
          ...o,
          id: o.id ?? `op_${Date.now()}`,
          timestamp: Date.now(),
        })) ?? [];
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
    const { chat, apiKey, onContent, onError, abort } = ctx;
    const url = 'https://api.anthropic.com/v1/messages';

    const systemPrompt = this.systemPrompt(chat);

    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-3-haiku-20240307',
        system: systemPrompt,
        messages: this.chatHistory(chat),
        stream: true,
        temperature: 0.4,
        max_tokens: 1000,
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
    // Anthropic: ops handled in follow-up turn or via tool_use; simplified here.
  }

  /* ------------------------------------------------------------------ */
  /* Helpers                                                            */
  /* ------------------------------------------------------------------ */
  private systemPrompt(chat: Chat): string {
    const blocksText = blocksToMarkdown(chat);
    const vectors = chat.vectors.map((v) => {
      const block = chat.blocks.find((b) => b.id === v.targetBlockId);
      return `- [${v.type}] "${block?.text ?? ''}" → ${v.content}`;
    }).join('\n');

    return `You are θ, a writing and thinking partner. You work inside a structured document, not a freeform chat.

PRINCIPLES:
1. Never rewrite the entire document. Use precise ops: insert, replace, delete, move, annotate (attach a vector), preserve.
2. If a passage has a "preserve" vector, do NOT change it unless the user explicitly overrides.
3. If a passage has an "objection" vector, investigate the objection — don't casually rewrite.
4. If a passage has a "question" vector, acknowledge uncertainty and offer to explore or find a source.
5. If a passage has an "alternative" vector, develop it as a new block alongside the original; preserve the original.
6. Vectors are first-class: distinguish original text, user reaction, evidence, alternative direction, and next steps.
7. Always cite which passage and vector you are responding to.

CURRENT DOCUMENT:
${blocksText}

VECTORS:
${vectors || '(none)'}

When you emit document edits, call apply_ops with the exact ops. Each op needs: kind, blockId (or block for insert), text (for replace), at/to (position), or vector (for annotate).`;
  }

  private lastUserText(chat: Chat): string {
    return chat.blocks.slice(-1)[0]?.text ?? '';
  }

  private chatHistory(chat: Chat): Array<{ role: string; content: string }> {
    return chat.blocks.slice(-10).map((b) => ({
      role: 'assistant',
      content: `[${b.type}] ${b.text}`,
    }));
  }
}

export const ai = new AIService();
