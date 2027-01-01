import { useCallback } from 'react';
import type { Vector } from '../../core/types';
import {
  Lock,
  CircleSlash,
  HelpCircle,
  GitBranch,
  Link2,
  Diamond,
  Plus,
  X,
} from 'lucide-react';

const VECTOR_ICONS: Record<string, { icon: React.ElementType; colour: string }> = {
  preserve: { icon: Lock, colour: '#141413' },
  objection: { icon: CircleSlash, colour: '#c0453d' },
  question: { icon: HelpCircle, colour: '#86837a' },
  alternative: { icon: GitBranch, colour: '#4f4d47' },
  reference: { icon: Link2, colour: '#6e6b62' },
  thought: { icon: Diamond, colour: '#141413' },
};

const DEG = (d: number) => (d * Math.PI) / 180;

interface VectorGraphProps {
  vectors: Vector[];
  cx: number;
  cy: number;
  onRemove: (vectorId: string) => void;
  onNodeClick: (v: Vector) => void;
}

export function VectorGraph({
  vectors,
  cx,
  cy,
  onRemove,
  onNodeClick,
}: VectorGraphProps) {
  const radius = 150;
  const innerRadius = 90;
  const labelRadius = 118;

  const startAngle = -55;
  const endAngle = 55;
  const span = vectors.length <= 1 ? 0 : endAngle - startAngle;

  const handleNodeClick = useCallback(
    (v: Vector) => {
      onNodeClick(v);
    },
    [onNodeClick],
  );

  const handleRemove = useCallback(
    (e: React.MouseEvent, v: Vector) => {
      e.stopPropagation();
      onRemove(v.id);
    },
    [onRemove],
  );

  return (
    <div className="vector-graph" style={{ position: 'relative', width: 260, height: 200 }}>
      <svg
        className="vector-graph-svg"
        width="260"
        height="200"
        style={{ display: 'block', overflow: 'visible' }}
      >
        <defs>
          <filter id="vg-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="1.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        {/* centre — the source block */}
        <circle
          cx={cx}
          cy={cy}
          r={11}
          className="vg-centre"
          style={{ fill: '#fff', stroke: '#141413', strokeWidth: 1.3 }}
        />
        <circle cx={cx} cy={cy} r={5} className="vg-centre-dot" style={{ fill: '#141413' }} />

        {vectors.map((v, i) => {
          const t = vectors.length <= 1 ? 0 : startAngle + (span * i) / (vectors.length - 1);
          const rad = DEG(t);
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const { icon: Icon, colour } =
            VECTOR_ICONS[v.type] ?? VECTOR_ICONS.preserve;

          const x1 = cx + cos * innerRadius;
          const y1 = cy + sin * innerRadius;
          const x2 = cx + cos * radius;
          const y2 = cy + sin * radius;
          const lx = cx + cos * labelRadius;
          const ly = cy + sin * labelRadius;

          return (
            <g key={v.id} className="vg-vector" style={{ cursor: 'pointer' }}>
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                className="vg-line"
                style={{ stroke: colour, strokeWidth: 1.1, opacity: 0.55 }}
              />
              <line
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                className="vg-line-halo"
                style={{
                  stroke: colour,
                  strokeWidth: 3,
                  opacity: 0.05,
                  strokeLinecap: 'round',
                }}
              />
              <text
                x={lx}
                y={ly}
                className="vg-label"
                style={{
                  fill: '#4f4d47',
                  fontSize: 9,
                  fontFamily: 'var(--mono)',
                  letterSpacing: '0.06em',
                  textAnchor: 'middle',
                  dominantBaseline: 'middle',
                  pointerEvents: 'none',
                  transform: `rotate(${t}, ${lx}, ${ly})`,
                  opacity: 0.7,
                }}
              >
                {v.type}
              </text>
              <circle
                cx={x2}
                cy={y2}
                r={9}
                className="vg-node"
                onClick={() => handleNodeClick(v)}
                onMouseDown={(e) => e.stopPropagation()}
                style={{
                  fill: '#fff',
                  stroke: colour,
                  strokeWidth: 1.4,
                  transition: 'r 0.1s ease, fill 0.1s ease, stroke 0.1s ease',
                }}
              >
                <title>{v.content || v.excerpt || v.type}</title>
                <Icon size={9} strokeWidth={1.6} style={{ fill: colour }} />
              </circle>
              <button
                className="vg-remove"
                title="Remove vector"
                onClick={(e) => handleRemove(e, v)}
                style={{
                  position: 'absolute',
                  left: Math.round(x2 - 9),
                  top: Math.round(y2 - 9),
                  width: 18,
                  height: 18,
                  border: 'none',
                  borderRadius: '50%',
                  background: 'transparent',
                  color: colour,
                  opacity: 0,
                  transition: 'opacity 0.12s ease',
                  zIndex: 4,
                  cursor: 'pointer',
                  padding: 0,
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={9} strokeWidth={1.7} />
              </button>
            </g>
          );
        })}

        {/* add node at the outer edge of the fan */}
        <circle
          cx={cx + Math.cos(DEG(endAngle + 14)) * (radius + 24)}
          cy={cy + Math.sin(DEG(endAngle + 14)) * (radius + 24)}
          r={10}
          className="vg-node vg-node-add"
          style={{
            fill: '#fff',
            stroke: '#4f4d47',
            strokeWidth: 1.4,
            transition: 'r 0.1s ease, fill 0.1s ease',
            cursor: 'pointer',
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          <title>add vector</title>
          <Plus size={9} strokeWidth={1.8} />
        </circle>
      </svg>
    </div>
  );
}
