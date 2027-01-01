/**
 * Technical-drawing backdrop: Ptolemaic epicycles, Riemannian latitude arcs,
 * a golden-ratio spiral, an Archimedean spiral and measurement ticks — drawn
 * as fine hairline geometry behind the workspace.
 */
export function GeoBackdrop() {
  const ticks: JSX.Element[] = [];
  const cx = 590;
  const cy = 470;
  for (let i = 0; i < 72; i++) {
    const a = (i * 5 * Math.PI) / 180;
    const major = i % 9 === 0;
    const r1 = 286;
    const r2 = major ? 304 : 294;
    ticks.push(
      <line
        key={i}
        x1={cx + Math.cos(a) * r1}
        y1={cy + Math.sin(a) * r1}
        x2={cx + Math.cos(a) * r2}
        y2={cy + Math.sin(a) * r2}
        strokeWidth={major ? 1 : 0.6}
      />,
    );
  }

  const spokes: JSX.Element[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i * 30 * Math.PI) / 180;
    spokes.push(
      <line
        key={i}
        x1={cx + Math.cos(a) * 70}
        y1={cy + Math.sin(a) * 70}
        x2={cx + Math.cos(a) * 286}
        y2={cy + Math.sin(a) * 236}
      />,
    );
  }

  return (
    <svg
      className="geo-backdrop"
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <g stroke="currentColor" fill="none" strokeWidth="1" vectorEffect="non-scaling-stroke">
        {/* ——— Ptolemaic system: deferent, epicycles, equant ——— */}
        <g transform="translate(1180 190)" opacity="0.2">
          <circle r="64" />
          <circle r="116" />
          <circle r="186" />
          <circle r="262" />
          <circle r="340" strokeDasharray="1 7" />
          <line x1="-340" y1="0" x2="340" y2="0" />
          <line x1="0" y1="-340" x2="0" y2="340" />
          <line x1="-186" y1="-186" x2="186" y2="186" strokeDasharray="1 6" />
          <line x1="-186" y1="186" x2="186" y2="-186" strokeDasharray="1 6" />
          <circle cx="70" cy="-118" r="34" />
          <circle cx="70" cy="-118" r="9" />
          <circle cx="-190" cy="140" r="22" />
          <circle cx="-148" cy="58" r="11" />
          <circle r="3" fill="currentColor" stroke="none" />
          <circle cx="70" cy="-118" r="2.4" fill="currentColor" stroke="none" />
          <circle cx="-190" cy="140" r="2" fill="currentColor" stroke="none" />
          <path d="M 70 -118 L -190 140" strokeDasharray="2 5" opacity="0.6" />
        </g>

        {/* ——— Riemannian latitude foliation ——— */}
        <g transform="translate(40 900)" opacity="0.18">
          <ellipse rx="480" ry="228" />
          <ellipse rx="392" ry="178" />
          <ellipse rx="308" ry="132" />
          <ellipse rx="228" ry="90" />
          <ellipse rx="152" ry="52" />
          <ellipse rx="84" ry="22" />
          <line x1="0" y1="-228" x2="0" y2="-22" strokeDasharray="1 6" />
          <line x1="0" y1="-132" x2="0" y2="-22" strokeDasharray="1 6" />
        </g>

        {/* ——— Golden rectangle & logarithmic spiral ——— */}
        <g transform="translate(44 66)" opacity="0.2">
          <rect x="0" y="0" width="322" height="199" />
          <line x1="199" y1="0" x2="199" y2="199" />
          <line x1="199" y1="123" x2="322" y2="123" />
          <line x1="199" y1="123" x2="277" y2="123" />
          <line x1="277" y1="123" x2="277" y2="199" />
          <line x1="277" y1="199" x2="277" y2="170" />
          <path
            d="M 0 199 A 199 199 0 0 1 199 0 A 123 123 0 0 1 322 123 A 76 76 0 0 1 246 199 A 47 47 0 0 1 199 152"
            strokeWidth="1.2"
          />
          <line x1="-26" y1="0" x2="0" y2="0" />
          <line x1="-26" y1="199" x2="0" y2="199" />
          <line x1="0" y1="-22" x2="0" y2="0" />
          <circle cx="199" cy="0" r="2.6" fill="currentColor" stroke="none" />
        </g>

        {/* ——— Central measuring circle: ticks, spokes, rings ——— */}
        <g opacity="0.12">
          <circle cx={cx} cy={cy} r="286" />
          <circle cx={cx} cy={cy} r="236" strokeDasharray="1 7" />
          <circle cx={cx} cy={cy} r="70" />
          {ticks}
          {spokes}
          <circle cx={cx} cy={cy} r="2.6" fill="currentColor" stroke="none" />
          <line x1={cx - 330} y1={cy} x2={cx + 330} y2={cy} strokeDasharray="1 8" />
          <line x1={cx} y1={cy - 330} x2={cx} y2={cy + 330} strokeDasharray="1 8" />
        </g>

        {/* ——— Archimedean spiral ——— */}
        <g transform="translate(1338 838)" opacity="0.2">
          <path
            d="M -118 0
               a 12 12 0 0 1 24 0
               a 24 24 0 0 1 -48 0
               a 36 36 0 0 1 72 0
               a 48 48 0 0 1 -96 0
               a 60 60 0 0 1 120 0
               a 72 72 0 0 1 -144 0
               a 84 84 0 0 1 168 0"
          />
          <line x1="-132" y1="0" x2="118" y2="0" strokeDasharray="1 6" />
        </g>

        {/* ——— Registration crosses ——— */}
        <g opacity="0.28">
          <path d="M 470 84 h 16 M 478 76 v 16" />
          <path d="M 924 84 h 16 M 932 76 v 16" />
          <path d="M 924 812 h 16 M 932 804 v 16" />
          <path d="M 470 812 h 16 M 478 804 v 16" />
          <path d="M 1108 486 h 12 M 1114 480 v 12" />
          <path d="M 300 560 h 12 M 306 554 v 12" />
        </g>

        {/* ——— Drafting labels ——— */}
        <g
          fill="currentColor"
          stroke="none"
          fontFamily="'JetBrains Mono', monospace"
          fontSize="8.5"
          letterSpacing="0.18em"
          opacity="0.55"
        >
          <text x="44" y="52">fig. i — golden section φ = 1.618</text>
          <text x="996" y="112">ptolemy · deferent r = 262</text>
          <text x="1008" y="124">epicycle r = 34</text>
          <text x="52" y="612">riemann · latitude foliation</text>
          <text x="1180" y="880">archimedes · r = a + bθ</text>
          <text x="806" y="776">θ / 01</text>
          <text x="806" y="788">ε → 0</text>
          <text x="330" y="470">0°</text>
          <text x="878" y="474">180°</text>
          <text x="606" y="190">90°</text>
          <text x="606" y="764">270°</text>
        </g>
      </g>
    </svg>
  );
}

export default GeoBackdrop;
