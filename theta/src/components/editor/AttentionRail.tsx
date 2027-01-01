import { useMemo } from 'react';
import { useActiveChat, useStoreActions, useUI } from '../../core/store';
import { Lock } from 'lucide-react';

export function AttentionRail() {
  const chat = useActiveChat();
  const { selectBlock: selBlock } = useStoreActions();
  const { attentionScores, lockedSpans } = useUI();

  const blockScores = useMemo(() => {
    if (!chat) return {};
    const now = Date.now();
    const out: Record<string, number> = {};
    for (const b of chat.blocks) {
      let score = 0;
      const age = now - b.updatedAt;
      score += Math.max(0, 1 - age / (7 * 24 * 60 * 60 * 1000)) * 0.2;
      const bv = chat.vectors.filter((v) => v.targetBlockId === b.id);
      score += Math.min(bv.length * 0.15, 0.45);
      if (bv.some((v) => v.type === 'preserve')) score += 0.3;
      if (bv.some((v) => v.type === 'objection' || v.type === 'question')) score += 0.2;
      const stored = attentionScores[b.id];
      if (typeof stored === 'number') score = stored;
      out[b.id] = Math.max(0, Math.min(1, score));
    }
    return out;
  }, [chat, attentionScores]);

  const lockedBlockIds = new Set(lockedSpans.map((l) => l.blockId));

  return (
    <div className="attention-rail">
      <div className="attention-rail-label">attention</div>
      <div className="attention-rail-bars">
        {chat?.blocks.map((b) => {
          const score = blockScores[b.id] ?? 0;
          const height = Math.max(6, score * 140);
          const locked = lockedBlockIds.has(b.id);
          return (
            <div
              key={b.id}
              className={`attention-bar ${locked ? 'is-locked' : ''}`}
              style={{ height: `${height}px` }}
              title={`${b.type} · attention ${Math.round(score * 100)}%${locked ? ' · locked' : ''}`}
              onClick={() => selBlock(b.id)}
            >
              {locked && <Lock size={8} strokeWidth={1.4} className="attention-lock-icon" />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
