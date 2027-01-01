import { useCallback, useState } from 'react';
import { Play, SkipBack, SkipForward, X } from 'lucide-react';
import { VectorSteeringDial } from './VectorSteeringDial';
import { useStoreActions, useUI } from '../../core/store';
import type { VectorType } from '../../core/types';

export function CockpitPanel({ isOpen }: { isOpen: boolean }) {
  const { steeringWeights, lockedSpans, generationPosition } = useUI();
  const actions = useStoreActions();
  const { setGenerationPosition: setPos, toggleCockpit: toggle } = actions;
  const [isGenerating, setIsGenerating] = useState(false);

  const dominant = Object.entries(steeringWeights).reduce(
    (best, [type, w]) => (w > best.w ? { type: type as VectorType, w } : best),
    { type: '' as VectorType, w: 0 },
  );

  const handleRegenerate = useCallback(() => {
    setIsGenerating(true);
    setPos(Math.min(1, generationPosition + 0.05));
    setTimeout(() => setIsGenerating(false), 800);
  }, [generationPosition, setPos]);

  return (
    <div className={`cockpit-panel ${isOpen ? 'is-open' : ''}`}>
      <div className="cockpit-inner">
        {/* left: steering dial */}
        <div className="cockpit-section cockpit-steering">
          <div className="cockpit-section-label">steering</div>
          <VectorSteeringDial />
          {dominant.w > 0.05 && (
            <div className="cockpit-steering-note">
              steering toward{' '}
              <span className="cockpit-steering-type">{dominant.type}</span> at{' '}
              <span className="cockpit-steering-strength">{Math.round(dominant.w * 100)}%</span>
            </div>
          )}
        </div>

        {/* center: scrubber */}
        <div className="cockpit-section cockpit-scrubber">
          <div className="cockpit-section-label">narrative position</div>
          <div className="scrubber-track">
            <div
              className="scrubber-fill"
              style={{ width: `${generationPosition * 100}%` }}
            />
            <div
              className="scrubber-knob"
              style={{ left: `${generationPosition * 100}%` }}
              onPointerDown={(e) => {
                e.preventDefault();
                const track = e.currentTarget.parentElement!;
                const onMove = (ev: PointerEvent) => {
                  const rect = track.getBoundingClientRect();
                  let p = (ev.clientX - rect.left) / rect.width;
                  p = Math.max(0, Math.min(1, p));
                  setPos(p);
                };
                const onUp = () => {
                  window.removeEventListener('pointermove', onMove);
                  window.removeEventListener('pointerup', onUp);
                };
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
              }}
            />
          </div>
          <div className="scrubber-hint">
            {generationPosition === 0
              ? 'start of draft'
              : generationPosition === 1
                ? 'end of draft'
                : `position ${Math.round(generationPosition * 100)}%`}
          </div>
          <div className="scrubber-actions">
            <button
              className="cockpit-btn"
              onClick={() => setPos(0)}
              title="Jump to start"
            >
              <SkipBack size={12} strokeWidth={1.8} />
            </button>
            <button
              className={`cockpit-btn cockpit-btn-primary ${isGenerating ? 'is-generating' : ''}`}
              onClick={handleRegenerate}
              title="Regenerate from here"
            >
              <Play size={12} strokeWidth={1.8} />
              <span>regenerate</span>
            </button>
            <button
              className="cockpit-btn"
              onClick={() => setPos(1)}
              title="Jump to end"
            >
              <SkipForward size={12} strokeWidth={1.8} />
            </button>
          </div>
        </div>

        {/* right: locks + controls */}
        <div className="cockpit-section cockpit-controls">
          <div className="cockpit-section-label">locks</div>
          <div className="locked-list">
            {lockedSpans.length > 0 ? (
              lockedSpans.map((lock) => (
                <div key={lock.id} className="locked-item">
                  <span className="locked-text">{lock.text.slice(0, 30)}{lock.text.length > 30 ? '…' : ''}</span>
                  <button
                    className="cockpit-btn cockpit-btn-danger"
                    onClick={() => actions.unlockSpan(lock.id)}
                    title="Unlock"
                  >
                    <X size={10} strokeWidth={1.6} />
                  </button>
                </div>
              ))
            ) : (
              <div className="locked-none">none locked</div>
            )}
          </div>
          <button
            className="cockpit-btn cockpit-btn-close"
            onClick={toggle}
            title="Close cockpit"
          >
            <X size={12} strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </div>
  );
}
