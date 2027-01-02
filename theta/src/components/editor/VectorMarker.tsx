import { useCallback } from 'react';
import type { Vector } from '../../core/types';
import { useStoreActions } from '../../core/store';
import { semanticsFor } from '../../core/vectorSemantics';
import { X } from 'lucide-react';

export function VectorMarker({ vectors }: { vectors: Vector[] }) {
  if (!vectors || vectors.length === 0) return null;
  const { removeVector: rmVector } = useStoreActions();

  const handleRemove = useCallback(
    (e: React.MouseEvent, v: Vector) => {
      e.stopPropagation();
      rmVector(v.id);
    },
    [rmVector],
  );

  return (
    <div className="vector-markers" data-no-sel>
      {vectors.map((v) => {
        const sem = semanticsFor(v.excerpt?.split(':')[0] ?? v.type);
        return (
          <button
            key={v.id}
            type="button"
            className={`vector-marker vector-marker-${v.type}`}
            title={[sem.label, v.content || v.excerpt || ''].filter(Boolean).join(' — ')}
            onClick={(e) => handleRemove(e, v)}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <span className="vector-marker-icon" style={{ color: sem.colour }}>
              {sem.icon}
            </span>
            <X size={8} strokeWidth={1.6} className="vector-marker-remove" />
          </button>
        );
      })}
    </div>
  );
}
