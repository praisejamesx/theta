/**
 * Technical-drawing backdrop — quiet, golden-ratio mathematics behind the page:
 *   fig. i    golden section       — φ = 1.618, rectangle & spiral
 *   fig. ii   logarithmic spiral   — growth, drawn as one hairline
 *   fig. iii  phyllotaxis          — the angle the sunflower chose
 *   fig. iv   zeta critical strip  — the music of the primes
 * Nothing dense crosses the writing column; the louder figures
 * (harmonograph, Lorenz, chord envelope) live on the landing page.
 */

const fmt = (n: number) => n.toFixed(1);

/* ——— fig. ii — logarithmic spiral: r = a·e^{bθ}, b = ln φ / (π/2) ——— */
const LOG_SPIRAL = (() => {
  const b = Math.log(1.6180339887) / (Math.PI / 2);
  const pts: string[] = [];
  const start = 18;
  for (let i = 0; i <= 520; i++) {
    const th = (i / 520) * Math.PI * 2 * 1.55;
    const r = start * Math.exp(b * th);
    pts.push(fmt(r * Math.cos(th - Math.PI / 2)) + ' ' + fmt(r * Math.sin(th - Math.PI / 2)));
  }
  return 'M ' + pts.join(' L ');
})();

/* ——— fig. iv — zeta zeros on the critical line ——— */
const ZETA_GAMMAS = [
  14.134725, 21.02204, 25.010858, 27.665182, 30.424876, 32.935062,
  35.467937, 37.655906, 40.91872, 43.327673, 48.168511, 49.773832,
];
const ZETA_YS = ZETA_GAMMAS.map((g) => 170 + ((g - 14) / 36) * 640);

export function GeoBackdrop() {
  /* fig. iii — phyllotaxis: n · 137.508° */
  const seeds: JSX.Element[] = [];
  for (let n = 1; n <= 260; n++) {
    const r = 6.6 * Math.sqrt(n);
    const a = n * 2.399963229728653; /* 137.508° in radians */
    seeds.push(
      <circle
        key={n}
        cx={fmt(r * Math.cos(a))}
        cy={fmt(r * Math.sin(a))}
        r={(0.8 + (n / 260) * 0.8).toFixed(2)}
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
        {/* ——— fig. i · golden rectangle & logarithmic spiral ——— */}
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

        {/* ——— fig. ii · one logarithmic spiral, hairline ——— */}
        <g transform="translate(690 466)" opacity="0.1">
          <path d={LOG_SPIRAL} />
          <circle r={1.8} fill="currentColor" stroke="none" />
        </g>

        {/* ——— fig. iii · phyllotaxis ——— */}
        <g transform="translate(1300 168)" opacity="0.17">
          {seeds}
        </g>

        {/* ——— fig. iv · zeta critical strip ——— */}
        <g opacity="0.13">
          <line x1={1000} y1={158} x2={1000} y2={830} />
          <line x1={1112} y1={158} x2={1112} y2={830} strokeDasharray="1 5" />
          <line x1={1056} y1={158} x2={1056} y2={830} strokeDasharray="2 6" />
          {ZETA_YS.map((y, i) => (
            <g key={i}>
              <line x1={1048} y1={y} x2={1064} y2={y} />
              <circle cx={1056} cy={y} r={1.3} fill="currentColor" stroke="none" />
            </g>
          ))}
        </g>

        {/* ——— registration crosses ——— */}
        <g opacity="0.26">
          <path d="M 470 84 h 16 M 478 76 v 16" />
          <path d="M 924 84 h 16 M 932 76 v 16" />
          <path d="M 470 812 h 16 M 478 804 v 16" />
          <path d="M 924 812 h 16 M 932 804 v 16" />
        </g>

        {/* ——— drafting labels ——— */}
        <g
          fill="currentColor"
          stroke="none"
          fontFamily="'JetBrains Mono', monospace"
          fontSize="8.5"
          letterSpacing="0.18em"
          opacity="0.55"
        >
          <text x="44" y="52">fig. i — golden section φ = 1.618</text>
          <text x="560" y="880">fig. ii — logarithmic spiral · r = e^bθ · b = ln φ / (π/2)</text>
          <text x="1188" y="310">fig. iii — phyllotaxis</text>
          <text x="1188" y="322">n · 137.508° — the sunflower's angle</text>
          <text x="1000" y="140">fig. iv — ζ(s) · nontrivial zeros</text>
          <text x="1000" y="152">critical strip · re s = 1/2</text>
          <text x="1070" y="176">γ₁ = 14.134…</text>
          <text x="1188" y="880">θ / 01 · ε → 0</text>
        </g>
      </g>
    </svg>
  );
}

export default GeoBackdrop;
