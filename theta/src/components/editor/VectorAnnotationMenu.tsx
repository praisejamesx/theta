import { useCallback } from 'react';
import { useStoreActions } from '../../core/store';
import { VECTOR_SEMANTICS, semanticsFor } from '../../core/vectorSemantics';
import { X } from 'lucide-react';

interface VectorAnnotationMenuProps {
  blockId: string;
  text: string;
  onClose: () => void;
  x: number;
  y: number;
}

export function VectorAnnotationMenu({ blockId, text, onClose, x, y }: VectorAnnotationMenuProps) {
  const { attachVector: attach } = useStoreActions();

  const handleAdd = useCallback(
    (key: string) => {
      const sem = semanticsFor(key);
      const excerpt = `${sem.key}: ${text}`;
      attach(sem.type, blockId, text, undefined, excerpt);
      onClose();
    },
    [blockId, text, attach, onClose],
  );

  return (
    <div
      className="vector-annotation-menu"
      style={{ left: x, top: y }}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="vector-annotation-callout">
        <div className="vector-annotation-head">
          <span className="vector-annotation-title">attach vector</span>
          <button
            className="vector-annotation-close"
            onClick={onClose}
            title="Close"
          >
            <X size={10} strokeWidth={1.6} />
          </button>
        </div>
        <div className="vector-annotation-options">
          {VECTOR_SEMANTICS.map((sem) => {
            return (
              <button
                key={sem.key}
                type="button"
                className="vector-annotation-option"
                title={sem.hint}
                onClick={() => handleAdd(sem.key)}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <span className="vector-annotation-icon" style={{ color: sem.colour }}>
                  {sem.icon}
                </span>
                <span className="vector-annotation-label">{sem.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
