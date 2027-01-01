import { useCallback, useRef, useState } from 'react';
import type { VectorType } from '../../core/types';
import { useStoreActions, useUI } from '../../core/store';

const RADIUS = 110;
const CENTER = 130;

const AXES: { type: VectorType; angle: number; label: string; colour: string }[] = [
  { type: 'thought', angle: -Math.PI / 2, label: 'thought', colour: '#141413' },
  { type: 'objection', angle: -Math.PI / 6, label: 'objection', colour: '#c0453d' },
  { type: 'alternative', angle: Math.PI / 6, label: 'alternative', colour: '#4f4d47' },
  { type: 'preserve', angle: Math.PI / 2, label: 'preserve', colour: '#141413' },
  { type: 'reference', angle: (5 * Math.PI) / 6, label: 'reference', colour: '#6e6b62' },
  { type: 'question', angle: -(5 * Math.PI) / 6, label: 'question', colour: '#86837a' },
];

function polarToCartesian(angle: number, r: number): { x: number; y: number } {
  return { x: CENTER + Math.cos(angle) * r, y: CENTER + Math.sin(angle) * r };
}

/** Compute steering weights from a handle position (angle + distance 0..1).
 * Each axis gets weight = distance * max(0, cos(angleDiff)),
 * normalised so the strongest axis equals distance. */
function weightsFromHandle(angle: number, distance: number): Record<VectorType, number> {
  const raw: Record<VectorType, number> = {} as Record<VectorType, number>;
  let maxRaw = 0;
  for (const a of AXES) {
    const diff = angle - a.angle;
    const alignment = Math.max(0, Math.cos(diff));
    raw[a.type] = distance * alignment;
    if (raw[a.type] > maxRaw) maxRaw = raw[a.type];
  }
  const out: Record<VectorType, number> = {} as Record<VectorType, number>;
  for (const a of AXES) {
    out[a.type] = maxRaw > 0 ? (raw[a.type] / maxRaw) * distance : 0;
  }
  return out;
}

export function VectorSteeringDial() {
  const actions = useStoreActions();
  const { setSteeringWeights: setWeights, toggleCockpit: toggle } = actions;
  const { steeringWeights } = useUI();
  const [dragging, setDragging] = useState(false);

  // derive handle position from current weights: dominant axis + max weight
  const dominant = AXES.reduce(
    (best, a) => (steeringWeights[a.type] > steeringWeights[best.type] ? a : best),
    AXES[0],
  );
  const strength = Math.max(...AXES.map((a) => steeringWeights[a.type]));
  const handleRef = useRef<SVGCircleElement | null>(null);

  const updateFromPosition = useCallback(
    (clientX: number, clientY: number) => {
      const el = handleRef.current;
      if (!el) return;
      const svg = el.ownerSVGElement!;
      const pt = svg.createSVGPoint();
      pt.x = clientX;
      pt.y = clientY;
      const p = pt.matrixTransform(svg.getScreenCTM()!.inverse());
      const dx = p.x - CENTER;
      const dy = p.y - CENTER;
      const dist = Math.min(1, Math.sqrt(dx * dx + dy * dy) / RADIUS);
      const angle = Math.atan2(dy, dx);
      setWeights(weightsFromHandle(angle, dist));
    },
    [setWeights],
  );

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    setDragging(true);
    updateFromPosition(e.clientX, e.clientY);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    updateFromPosition(e.clientX, e.clientY);
  };

  const onPointerUp = () => setDragging(false);

  return (
    <div className="cockpit-dial-wrap" onPointerMove={onPointerMove as any} onPointerUp={onPointerUp as any}>
      <div className="cockpit-dial-label">vector steering</div>
      <svg
        className="cockpit-dial"
        width={CENTER * 2}
        height={CENTER * 2 + 34}
        viewBox={`0 0 ${CENTER * 2} ${CENTER * 2 + 34}`}
      >
        <defs>
          <radialGradient id="dial-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#141413" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#141413" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* grid circles */}
        {[25, 50, 75, 100].map((pct) => {
          const r = (RADIUS * pct) / 100;
          return (
            <circle
              key={pct}
              cx={CENTER}
              cy={CENTER}
              r={r}
              fill="none"
              stroke="var(--line)"
              strokeWidth={0.5}
              className="dial-grid"
            />
          );
        })}

        {/* axis lines */}
        {AXES.map((a) => {
          const end = polarToCartesian(a.angle, RADIUS + 4);
          return (
            <line
              key={a.type}
              x1={CENTER}
              y1={CENTER}
              x2={end.x}
              y2={end.y}
              stroke="var(--faint)"
              strokeWidth={0.5}
              className="dial-axis"
            />
          );
        })}

        {/* resultant line from center to handle */}
        <line
          x1={CENTER}
          y1={CENTER}
          x2={polarToCartesian(dominant.angle, strength * RADIUS).x}
          y2={polarToCartesian(dominant.angle, strength * RADIUS).y}
          stroke={dominant.colour}
          strokeWidth={2.5}
          strokeLinecap="round"
          className="dial-resultant"
          style={{ opacity: strength > 0.05 ? 0.9 : 0.3 }}
        />

        {/* per-axis spokes showing individual weights */}
        {AXES.map((a) => {
          const w = steeringWeights[a.type];
          if (w <= 0.02) return null;
          const end = polarToCartesian(a.angle, w * RADIUS);
          return (
            <line
              key={a.type}
              x1={CENTER}
              y1={CENTER}
              x2={end.x}
              y2={end.y}
              stroke={a.colour}
              strokeWidth={1.4}
              strokeLinecap="round"
              className="dial-spoke"
              style={{ opacity: 0.5 + w * 0.5 }}
            />
          );
        })}

        {/* handle */}
        <circle
          ref={handleRef}
          cx={polarToCartesian(dominant.angle, strength * RADIUS).x}
          cy={polarToCartesian(dominant.angle, strength * RADIUS).y}
          r={9}
          fill="#fff"
          stroke="#c0453d"
          strokeWidth={1.6}
          className="dial-handle"
          style={{
            cursor: dragging ? 'grabbing' : 'grab',
            filter: 'drop-shadow(0 2px 4px rgba(20,20,18,0.25))',
            transition: 'r 0.1s ease',
          }}
          onPointerDown={onPointerDown}
        >
          <title>drag to steer generation</title>
        </circle>
      </svg>

      <div className="cockpit-dial-readout">
        {AXES.map((a) => {
          const w = steeringWeights[a.type];
          if (w <= 0.02) return null;
          const pct = Math.round(w * 100);
          return (
            <div
              key={a.type}
              className="dial-readout-item"
              style={{ color: a.colour }}
            >
              <span className="dial-readout-label">{a.label}</span>
              <span className="dial-readout-value">{pct}%</span>
            </div>
          );
        })}
      </div>

      <button
        className="cockpit-close"
        onClick={toggle}
        title="Close cockpit"
      >
        ✕
      </button>
    </div>
  );
}
