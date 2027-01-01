import type { Op, Chat, BlockType, VectorType } from './types';
import { newBlock, newVector, normalizeBlockType } from './ops';
import {
  getProvider,
  providerWire,
  resolveBase,
  resolveModel,
  apiErrorText,
  providerFetch,
  markKeyVerified,
  type ProviderConfig,
} from './providers';

export interface AIContext {
  chat: Chat;
  selectedBlockId: string | null;
  prompt: string;
  providerId: string;
  config: ProviderConfig | undefined;
  onOp: (ops: Op[]) => void;
  onContent: (text: string) => void;
  /** streamed reasoning/thinking deltas (when the model exposes them) */
  onThinking?: (text: string) => void;
  onComplete: () => void;
  onError: (err: string) => void;
  /** active steering weights (0..1 per vector type) from the cockpit dial */
  steeringWeights: Record<VectorType, number>;
}

const FENCE = '```';
const OPS_TAG = `${FENCE}theta-ops`;
const BLOCK_TYPES: BlockType[] = [
  'paragraph',
  'h1',
  'h2',
  'h3',
  'quote',
  'code',
  'bullet',
  'numbered',
  'divider',
  'math',
  'chart',
  'image',
  'embed',
  'table',
];
const VECTOR_TYPES: VectorType[] = [
  'thought',
  'objection',
  'question',
  'alternative',
  'reference',
  'preserve',
];

function truncate(s: string, n: number): string {
  const clean = s.replace(/\s+/g, ' ').trim();
  return clean.length > n ? clean.slice(0, n - 1).trimEnd() + '…' : clean;
}

/* ------------------------------------------------------------------ */
/* System prompt                                                       */
/* ------------------------------------------------------------------ */
function systemPrompt(chat: Chat, steeringWeights: Record<VectorType, number>): string {
  const blocksText = chat.blocks
    .map((b, i) => `[${i + 1}] (${b.type}, id=${b.id}) ${b.text}`)
    .join('\n');
  const vectors = (chat.vectors ?? [])
    .map((v) => {
      const block = chat.blocks.find((b) => b.id === v.targetBlockId);
      return `- [${v.type}] on block ${v.targetBlockId} "${truncate(block?.text ?? '', 80)}": ${v.content || '(no note)'}${v.excerpt ? ` · excerpt: "${v.excerpt}"` : ''}`;
    })
    .join('\n');

  const activeSteering = Object.entries(steeringWeights)
    .filter(([, w]) => w > 0.05)
    .map(([t, w]) => `- ${t}: ${Math.round(w * 100)}%`)
    .join('\n');

  return `You are theta, a writing and thinking partner inside a structured document. You speak plainly and concisely. You edit the document only through the theta-ops protocol below.

DOCUMENT MODEL
- The document is a list of blocks: id, type, text. Types: paragraph, h1, h2, h3, quote, code, bullet, numbered, divider, math (LaTeX in text), chart (chart spec JSON or CSV in text), image (JSON {src,alt,caption}), embed (url), table (markdown table). Inline markdown and $LaTeX$ are supported inside paragraphs.
- Vectors are notes attached to blocks: thought, objection, question, alternative, reference, preserve.

PRINCIPLES
1. Never rewrite the whole document. Make precise edits with a few small ops.
2. If a passage has a "preserve" vector, do NOT change it unless the user explicitly overrides it.
3. If a passage has an "objection" vector, take the objection seriously — examine the concern; do not casually rewrite the passage.
4. If a passage has a "question" vector, acknowledge uncertainty and offer to explore or find a source.
5. If a passage has an "alternative" vector, develop it as a new block alongside the original; preserve the original.
6. Keep chat replies short: what you changed and why. Do not restate the whole document or dump the ops in prose.

ACTIVE STEERING (cockpit dial)
The user has set the following steering weights. Bias your generation toward these dimensions:
${activeSteering || '(none — neutral)'}

EDITING — the theta-ops block
When the document should change, end your reply with exactly one fenced block like this:

${FENCE}theta-ops
{"ops":[
  {"kind":"insert","text":"new paragraph text","blockType":"paragraph","at":"<block id to insert after; omit to append at the end>"},
  {"kind":"replace","blockId":"<block id>","text":"new text for that block"},
  {"kind":"delete","blockId":"<block id>"},
  {"kind":"move","blockId":"<block id>","to":"<block id to place it after>"},
  {"kind":"setVector","vector":{"id":"v_1","type":"thought|objection|question|alternative|reference|preserve","targetBlockId":"<block id>","content":"note"}}
]}
${FENCE}

The fenced block is hidden from the reader and applied to the document automatically. Use real block ids from the document below. Write any explanation outside the block. If no document change is needed, do not emit the block.

CURRENT DOCUMENT
${blocksText || '(empty)'}

VECTORS
${vectors || '(none)'}`;
}

/* ------------------------------------------------------------------ */
/* Conversation turns                                                  */
/* ------------------------------------------------------------------ */
interface Turn {
  role: 'user' | 'assistant';
  content: string;
}

function buildTurns(chat: Chat, prompt: string, selectedBlockId: string | null): Turn[] {
  const selected = selectedBlockId
    ? chat.blocks.find((b) => b.id === selectedBlockId)
    : null;
  let userText = prompt.trim() || 'Continue working with the draft.';
  if (selected && selected.text?.trim()) {
    userText = `[selected passage — block ${selected.id}: "${truncate(selected.text, 240)}"]\n\n${userText}`;
  }

  const prior: Turn[] = (chat.messages ?? [])
    .filter(
      (m) =>
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0,
    )
    .slice(-16)
    .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content.trim() }));

  // The caller may or may not have persisted the new user message yet.
  const last = prior[prior.length - 1];
  if (last && last.role === 'user' && last.content === prompt.trim()) prior.pop();

  const turns: Turn[] = [];
  for (const t of [...prior, { role: 'user' as const, content: userText }]) {
    const prev = turns[turns.length - 1];
    if (prev && prev.role === t.role) prev.content = `${prev.content}\n\n${t.content}`;
    else turns.push({ ...t });
  }
  while (turns.length && turns[0].role === 'assistant') turns.shift();
  return turns;
}

/* ------------------------------------------------------------------ */
/* Ops protocol parsing                                                */
/* ------------------------------------------------------------------ */
function visibleLength(full: string): number {
  const m = full.match(/```[ \t]*theta-ops/i);
  if (m && m.index !== undefined) return m.index;
  // Hold back a trailing partial fence opener while it streams in.
  const lower = full.toLowerCase();
  const max = Math.min(lower.length, OPS_TAG.length + 2);
  for (let k = max; k >= 3; k--) {
    const suffix = lower.slice(-k);
    if (OPS_TAG.startsWith(suffix)) return full.length - k;
    if (OPS_TAG.startsWith(suffix.replace(/\s+/g, ' '))) return full.length - k;
    if (OPS_TAG.replace(/\s+/g, '').startsWith(suffix.replace(/\s+/g, ''))) {
      return full.length - k;
    }
  }
  return full.length;
}

function materializeOps(raw: unknown[]): Op[] {
  const out: Op[] = [];
  let n = 0;
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const o = item as Record<string, any>;
    const kind = String(o.kind ?? '');
    if (
      !['insert', 'replace', 'delete', 'move', 'annotate', 'preserve', 'setVector', 'removeVector'].includes(
        kind,
      )
    ) {
      continue;
    }
    const timestamp = Date.now();
    const id =
      typeof o.id === 'string' && o.id
        ? o.id
        : `op_${timestamp}_${(n++).toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

    if (kind === 'insert') {
      let block;
      if (o.block && typeof o.block === 'object' && typeof o.block.text === 'string') {
        block = newBlock(String(o.block.text), normalizeBlockType(String(o.block.type ?? 'paragraph')));
      } else if (typeof o.text === 'string') {
        block = newBlock(
          o.text,
          BLOCK_TYPES.includes(o.blockType) ? (o.blockType as BlockType) : 'paragraph',
        );
      } else {
        continue;
      }
      const op: Op = { id, timestamp, kind: 'insert', block };
      if (typeof o.at === 'string' && o.at) op.at = o.at;
      out.push(op);
    } else if (kind === 'replace') {
      if (typeof o.blockId !== 'string' || !o.blockId) continue;
      const op: Op = {
        id,
        timestamp,
        kind: 'replace',
        blockId: o.blockId,
        text: typeof o.text === 'string' ? o.text : '',
      };
      if (BLOCK_TYPES.includes(o.blockType)) op.blockType = o.blockType as BlockType;
      out.push(op);
    } else if (kind === 'delete') {
      if (typeof o.blockId !== 'string' || !o.blockId) continue;
      out.push({ id, timestamp, kind: 'delete', blockId: o.blockId });
    } else if (kind === 'move') {
      if (typeof o.blockId !== 'string' || !o.blockId) continue;
      const op: Op = { id, timestamp, kind: 'move', blockId: o.blockId };
      if (typeof o.to === 'string' && o.to) op.to = o.to;
      out.push(op);
    } else if (kind === 'preserve') {
      if (typeof o.blockId !== 'string' || !o.blockId) continue;
      out.push({ id, timestamp, kind: 'preserve', blockId: o.blockId });
    } else if (kind === 'removeVector') {
      if (typeof o.vectorId !== 'string' || !o.vectorId) continue;
      out.push({ id, timestamp, kind: 'removeVector', vectorId: o.vectorId });
    } else if (kind === 'setVector' || kind === 'annotate') {
      const v = o.vector;
      if (!v || typeof v !== 'object') continue;
      const target =
        typeof v.targetBlockId === 'string' && v.targetBlockId
          ? v.targetBlockId
          : typeof o.blockId === 'string'
            ? o.blockId
            : '';
      if (!target || typeof v.content !== 'string') continue;
      const type = VECTOR_TYPES.includes(v.type) ? (v.type as VectorType) : 'thought';
      const vector = newVector(
        type,
        target,
        v.content,
        typeof v.id === 'string' && v.id ? v.id : undefined,
        typeof v.excerpt === 'string' ? v.excerpt : undefined,
      );
      if (v.source && typeof v.source === 'object') vector.source = v.source;
      if (kind === 'annotate') {
        const op: Op = { id, timestamp, kind: 'annotate', blockId: target, vector };
        out.push(op);
      } else {
        out.push({ id, timestamp, kind: 'setVector', vector });
      }
    }
  }
  return out;
}

function parseOpsFromText(text: string): Op[] {
  const raw: unknown[] = [];

  const opsFence = /```[ \t]*theta-ops[ \t]*\r?\n?([\s\S]*?)```/gi;
  for (const m of text.matchAll(opsFence)) {
    try {
      const j = JSON.parse(m[1].trim());
      if (Array.isArray(j?.ops)) raw.push(...j.ops);
      else if (Array.isArray(j)) raw.push(...j);
    } catch {
      /* malformed fence */
    }
  }

  if (raw.length === 0) {
    // Tolerate models that wrap the JSON in a plain code fence.
    const anyFence = /```(?:json)?[ \t]*\r?\n([\s\S]*?)```/gi;
    for (const m of text.matchAll(anyFence)) {
      try {
        const j = JSON.parse(m[1].trim());
        if (Array.isArray(j?.ops)) raw.push(...j.ops);
        else if (j && typeof j === 'object' && typeof j.kind === 'string') raw.push(j);
      } catch {
        /* not json */
      }
    }
  }

  return materializeOps(raw);
}

/* ------------------------------------------------------------------ */
/* SSE reader                                                          */
/* ------------------------------------------------------------------ */
async function consumeSSE(
  res: Response,
  signal: AbortSignal,
  onData: (data: string) => void,
): Promise<void> {
  const reader = res.body?.getReader();
  if (!reader) throw new Error('empty response body');
  const decoder = new TextDecoder();
  let buffer = '';

  const handleLine = (line: string) => {
    const l = line.replace(/\r$/, '');
    if (!l.startsWith('data:')) return;
    const data = l.slice(5).trim();
    if (data) onData(data);
  };

  while (true) {
    if (signal.aborted) {
      try {
        await reader.cancel();
      } catch {
        /* ignore */
      }
      return;
    }
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      handleLine(buffer.slice(0, nl));
      buffer = buffer.slice(nl + 1);
    }
  }
  buffer += decoder.decode();
  if (buffer.trim()) handleLine(buffer);
}

/* ------------------------------------------------------------------ */
/* Service                                                             */
/* ------------------------------------------------------------------ */
export class AIService {
  private controller: AbortController | null = null;

  abort() {
    this.controller?.abort();
    this.controller = null;
  }

  async stream(context: AIContext): Promise<void> {
    this.controller = new AbortController();
    try {
      await this.run(context, this.controller.signal);
    } catch (err) {
      if (this.controller?.signal.aborted) return;
      context.onError(err instanceof Error ? err.message : 'AI error');
    } finally {
      context.onComplete();
      this.controller = null;
    }
  }

  private async run(ctx: AIContext, signal: AbortSignal): Promise<void> {
    const def = getProvider(ctx.providerId);
    const cfg = ctx.config;
    const wire = providerWire(def, cfg);
    const base = resolveBase(def, cfg);
    const model = resolveModel(def, cfg).replace(/^models\//, '');
    const key = (cfg?.apiKey ?? '').trim();

    if (!base) {
      ctx.onError(`${def.label}: set a base URL in settings.`);
      return;
    }
    if (!model) {
      ctx.onError(`${def.label}: choose a model in settings.`);
      return;
    }

    const system = systemPrompt(ctx.chat, ctx.steeringWeights);
    const turns = buildTurns(ctx.chat, ctx.prompt, ctx.selectedBlockId);

    // Streaming display buffer: hold back anything from the theta-ops fence onward.
    let full = '';
    let shown = 0;
    const push = (text: string) => {
      if (!text) return;
      full += text;
      const target = visibleLength(full);
      if (target > shown) {
        ctx.onContent(full.slice(shown, target));
        shown = target;
      }
    };
    const think = (text?: string) => {
      if (text) ctx.onThinking?.(text);
    };

    let res: Response;
    if (wire === 'openai') {
      res = await providerFetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(key ? { Authorization: `Bearer ${key}` } : {}),
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: system }, ...turns],
          stream: true,
        }),
        signal,
      });
    } else if (wire === 'anthropic') {
      res = await providerFetch(`${base}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
          ...(key ? { 'x-api-key': key } : {}),
        },
        body: JSON.stringify({
          model,
          system,
          messages: turns,
          stream: true,
          max_tokens: 4096,
        }),
        signal,
      });
    } else {
      res = await providerFetch(
        `${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(key ? { 'x-goog-api-key': key } : {}),
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: turns.map((t) => ({
              role: t.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: t.content }],
            })),
          }),
          signal,
        },
      );
    }

    if (!res.ok) {
      ctx.onError(`${def.label}: ${apiErrorText(res.status, await res.text())}`);
      return;
    }
    // a successful response proves the key works — remember it so future visits skip verification
    if (key) void markKeyVerified(ctx.providerId, cfg);

    const contentType = (res.headers.get('content-type') ?? '').toLowerCase();

    if (!contentType.includes('text/event-stream')) {
      // Provider ignored stream:true and returned a single JSON payload.
      const raw = await res.text();
      let j: any;
      try {
        j = JSON.parse(raw);
      } catch {
        ctx.onError(`${def.label}: unexpected response — ${raw.slice(0, 200)}`);
        return;
      }
      if (j?.error) {
        const msg = typeof j.error === 'string' ? j.error : j.error.message ?? JSON.stringify(j.error);
        ctx.onError(`${def.label}: ${String(msg).slice(0, 300)}`);
        return;
      }
      let text = '';
      if (wire === 'openai') {
        const msg = j?.choices?.[0]?.message;
        const th = msg?.reasoning_content ?? msg?.reasoning ?? msg?.thinking;
        if (typeof th === 'string') think(th);
        text = msg?.content ?? j?.choices?.[0]?.text ?? '';
      } else if (wire === 'anthropic') {
        const parts: any[] = j?.content ?? [];
        think(
          parts
            .filter((c) => c?.type === 'thinking')
            .map((c) => c?.thinking ?? '')
            .join(''),
        );
        text = parts
          .map((c) => (c?.type === 'text' ? c.text ?? '' : ''))
          .join('');
      } else {
        for (const p of j?.candidates?.[0]?.content?.parts ?? []) {
          if (p?.thought) think(typeof p.text === 'string' ? p.text : '');
          else if (typeof p?.text === 'string') text += p.text;
        }
      }
      push(text);
    } else {
      await consumeSSE(res, signal, (data) => {
        if (data === '[DONE]') return;
        let evt: any;
        try {
          evt = JSON.parse(data);
        } catch {
          return;
        }
        if (wire === 'openai') {
          if (evt?.error) {
            const msg =
              typeof evt.error === 'string' ? evt.error : evt.error.message ?? JSON.stringify(evt.error);
            throw new Error(`${def.label}: ${String(msg).slice(0, 300)}`);
          }
          const delta = evt?.choices?.[0]?.delta ?? evt?.choices?.[0]?.message;
          if (delta) {
            const th = delta.reasoning_content ?? delta.reasoning ?? delta.thinking;
            if (typeof th === 'string' && th) think(th);
            if (typeof delta.content === 'string' && delta.content) push(delta.content);
          }
        } else if (wire === 'anthropic') {
          if (evt?.type === 'content_block_delta' && evt.delta?.type === 'thinking_delta') {
            think(evt.delta.thinking ?? evt.delta.text ?? '');
          } else if (evt?.type === 'content_block_delta' && evt.delta?.type === 'text_delta') {
            push(evt.delta.text ?? '');
          } else if (evt?.type === 'error') {
            throw new Error(`${def.label}: ${evt.error?.message ?? 'stream error'}`);
          }
        } else {
          if (evt?.error) {
            throw new Error(`${def.label}: ${evt.error.message ?? 'stream error'}`);
          }
          const parts = evt?.candidates?.[0]?.content?.parts ?? [];
          for (const p of parts) {
            if (!p) continue;
            if (p.thought) {
              if (typeof p.text === 'string') think(p.text);
            } else if (typeof p.text === 'string') {
              push(p.text);
            }
          }
        }
      });
    }

    if (signal.aborted) return;

    const ops = parseOpsFromText(full);
    if (ops.length) ctx.onOp(ops);
  }
}

export const ai = new AIService();
