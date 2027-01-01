import { Pencil } from 'lucide-react';
import { CHART_TYPE_LABELS } from '../../core/templates';

export type ChartType = 'line' | 'area' | 'bar' | 'candlestick' | 'pie';
export type YFormat = 'number' | 'currency' | 'percent';

export interface Series {
  name: string;
  values: number[];
}

export interface Candle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface ChartSpec {
  type: ChartType;
  title: string;
  x: string[];
  series: Series[];
  candles: Candle[];
  yFormat: YFormat;
}

const PALETTE = ['#1c1b18', '#9a6b3f', '#3f6f7a', '#a14d3a', '#5f7a4d', '#7a5a8a', '#b08a2e'];
const UP = '#3f7a52';
const DOWN = '#c0453d';

const TYPE_ALIAS: Record<string, ChartType> = {
  line: 'line',
  spline: 'line',
  area: 'area',
  bar: 'bar',
  column: 'bar',
  candlestick: 'candlestick',
  candles: 'candlestick',
  ohlc: 'candlestick',
  finance: 'candlestick',
  financial: 'candlestick',
  stock: 'candlestick',
  pie: 'pie',
  donut: 'pie',
};

export function normalizeChartType(raw: unknown): ChartType {
  const key = String(raw ?? '').toLowerCase().trim();
  return TYPE_ALIAS[key] ?? 'line';
}

function normalizeFormat(raw: unknown): YFormat {
  const key = String(raw ?? '').toLowerCase().trim();
  if (key === 'currency' || key === 'usd' || key === '$') return 'currency';
  if (key === 'percent' || key === 'percentage' || key === '%') return 'percent';
  return 'number';
}

function num(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[$,\s%]/g, '');
    if (!cleaned) return NaN;
    return Number(cleaned);
  }
  return NaN;
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',' || ch === '\t' || ch === ';') {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function parseCsvChart(raw: string): ChartSpec {
  const rows: string[][] = [];
  const meta: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    if (t.startsWith('#')) {
      const m = /^#\s*(type|title|yformat|y-format|format)\b\s*:?\s*(.*)$/i.exec(t);
      if (m) meta[m[1].toLowerCase()] = m[2].trim();
      continue;
    }
    rows.push(splitCsvLine(t));
  }
  if (rows.length < 2) {
    throw new Error('CSV needs a header row and at least one data row, e.g. "label, revenue, costs".');
  }
  const header = rows[0];
  if (header.length < 2) {
    throw new Error('CSV needs a label column and at least one numeric column.');
  }
  const dataRows = rows.slice(1);
  const lowerHeader = header.map((h) => h.toLowerCase().trim());
  const hasOhlc = ['open', 'high', 'low', 'close'].every((k) => lowerHeader.includes(k));
  const type = normalizeChartType(meta.type ?? (hasOhlc ? 'candlestick' : undefined));
  const yFormat = normalizeFormat(meta.yformat ?? meta['y-format'] ?? meta.format);
  const title = meta.title || '';

  if (type === 'candlestick') {
    const col = (name: string) => lowerHeader.indexOf(name);
    const oi = col('open');
    const hi = col('high');
    const li = col('low');
    const ci = col('close');
    const vi = col('volume');
    if (oi < 0 || ci < 0) {
      throw new Error('candlestick CSV needs open, high, low and close columns.');
    }
    const dateIdx = col('date') >= 0 ? col('date') : col('time') >= 0 ? col('time') : col('label') >= 0 ? col('label') : 0;
    const candles: Candle[] = [];
    for (const r of dataRows) {
      if (!r.length) continue;
      const open = num(r[oi]);
      const close = num(r[ci]);
      if (!Number.isFinite(open) || !Number.isFinite(close)) continue;
      const hRaw = num(r[hi]);
      const lRaw = num(r[li]);
      const high = Number.isFinite(hRaw) ? hRaw : Math.max(open, close);
      const low = Number.isFinite(lRaw) ? lRaw : Math.min(open, close);
      const vol = vi >= 0 ? num(r[vi]) : NaN;
      candles.push({
        date: r[dateIdx] || String(candles.length + 1),
        open,
        high: Math.max(high, open, close),
        low: Math.min(low, open, close),
        close,
        volume: Number.isFinite(vol) ? vol : undefined,
      });
    }
    if (!candles.length) {
      throw new Error('candlestick CSV rows need numeric open / high / low / close values.');
    }
    return { type, title, x: [], series: [], candles, yFormat };
  }

  const x: string[] = [];
  const series: Series[] = header.slice(1).map((name, idx) => ({ name: name || `series ${idx + 1}`, values: [] }));
  let numericSeen = false;
  for (const r of dataRows) {
    if (!r.length || (!r[0] && r.slice(1).every((c) => !c))) continue;
    x.push(r[0] || String(x.length + 1));
    for (let s = 0; s < series.length; s++) {
      const v = num(r[s + 1]);
      if (Number.isFinite(v)) numericSeen = true;
      series[s].values.push(Number.isFinite(v) ? v : 0);
    }
  }
  if (!x.length || !numericSeen) {
    throw new Error('CSV columns after the first must contain numbers.');
  }
  return {
    type,
    title,
    x,
    series,
    candles: [],
    yFormat,
  };
}

function parseJsonChart(raw: string): ChartSpec {
  let j: any;
  try {
    j = JSON.parse(raw);
  } catch (err) {
    throw new Error(`invalid JSON — ${err instanceof Error ? err.message : 'syntax error'}`);
  }
  if (!j || typeof j !== 'object' || Array.isArray(j)) {
    throw new Error('chart spec must be a JSON object.');
  }
  const inferred = j.type ?? (Array.isArray(j.data) || Array.isArray(j.candles) ? 'candlestick' : undefined);
  const type = normalizeChartType(inferred);
  const title = typeof j.title === 'string' ? j.title : '';
  const yFormat = normalizeFormat(j.yFormat ?? j.format);
  if (type === 'candlestick') {
    const list = Array.isArray(j.data) ? j.data : Array.isArray(j.candles) ? j.candles : [];
    const candles: Candle[] = [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i] ?? {};
      const open = num(c.open);
      const close = num(c.close);
      if (!Number.isFinite(open) || !Number.isFinite(close)) continue;
      const high = Number.isFinite(num(c.high)) ? num(c.high) : Math.max(open, close);
      const low = Number.isFinite(num(c.low)) ? num(c.low) : Math.min(open, close);
      const volume = num(c.volume);
      candles.push({
        date: String(c.date ?? c.label ?? c.time ?? i + 1),
        open,
        high: Math.max(high, open, close),
        low: Math.min(low, open, close),
        close,
        volume: Number.isFinite(volume) ? volume : undefined,
      });
    }
    if (!candles.length) {
      throw new Error('candlestick needs "data": [{ date, open, high, low, close, volume }].');
    }
    return { type, title, x: [], series: [], candles, yFormat };
  }

  let x: string[] = Array.isArray(j.x) ? j.x.map(String) : Array.isArray(j.labels) ? j.labels.map(String) : [];
  let rawSeries = j.series;
  if (!Array.isArray(rawSeries) && Array.isArray(j.values)) {
    rawSeries = [{ name: typeof j.name === 'string' ? j.name : title || 'value', values: j.values }];
  }
  if (!Array.isArray(rawSeries)) {
    throw new Error('chart spec needs "series": [{ name, values: [...] }] (or "data" for candlesticks).');
  }
  const series: Series[] = rawSeries.map((s: any, i: number) => {
    const vals = Array.isArray(s?.values) ? s.values : Array.isArray(s?.data) ? s.data : [];
    return {
      name: String(s?.name ?? `series ${i + 1}`),
      values: vals.map((v: unknown) => {
        const n = num(v);
        return Number.isFinite(n) ? n : 0;
      }),
    };
  });
  if (!series.length || !series.some((s) => s.values.length)) {
    throw new Error('series values must be arrays of numbers.');
  }
  const n = Math.max(x.length, ...series.map((s) => s.values.length));
  if (x.length < n) {
    x = x.concat(Array.from({ length: n - x.length }, (_, i) => String(x.length + i + 1)));
  }
  for (const s of series) {
    while (s.values.length < n) s.values.push(0);
  }
  return { type, title, x: x.slice(0, n), series, candles: [], yFormat };
}

export function parseChart(text: string): { spec?: ChartSpec; error?: string } {
  const raw = (text ?? '').trim();
  if (!raw) return { error: 'empty chart — add a JSON spec or CSV rows.' };
  try {
    if (raw.startsWith('{')) return { spec: parseJsonChart(raw) };
    return { spec: parseCsvChart(raw) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'could not read chart data.' };
  }
}

export function switchChartType(text: string, type: ChartType): string {
  const raw = (text ?? '').trim();
  if (raw.startsWith('{')) {
    try {
      const j = JSON.parse(raw);
      if (j && typeof j === 'object') {
        j.type = type;
        return JSON.stringify(j, null, 2);
      }
    } catch {
      return text;
    }
  }
  if (/^#\s*type\s*:/im.test(raw)) {
    return raw.replace(/^#\s*type\s*:.*$/im, `# type: ${type}`);
  }
  return `# type: ${type}\n${raw}`;
}

/* ------------------------------------------------------------------ */
/* Formatting + scales                                                 */
/* ------------------------------------------------------------------ */

function trimZero(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '';
  return n.toFixed(digits).replace(/\.0+$|(\.\d*?)0+$/, '$1');
}

function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e9) return `${trimZero(n / 1e9, 2)}B`;
  if (a >= 1e6) return `${trimZero(n / 1e6, 2)}M`;
  if (a >= 1e4) return `${trimZero(n / 1e3, 1)}k`;
  if (a >= 1000) return `${trimZero(n / 1e3, 2)}k`;
  if (a >= 100) return trimZero(n, 0);
  if (a >= 10) return trimZero(n, 1);
  return trimZero(n, a < 1 ? 2 : 1);
}

export function formatValue(n: number, fmt: YFormat): string {
  if (!Number.isFinite(n)) return '—';
  if (fmt === 'currency') {
    const a = Math.abs(n);
    return `${n < 0 ? '-' : ''}$${a >= 100 ? compact(a) : trimZero(a, a < 10 ? 2 : 1)}`;
  }
  if (fmt === 'percent') return `${compact(n)}%`;
  return compact(n);
}

interface Scale {
  lo: number;
  hi: number;
  ticks: number[];
}

function niceStep(range: number, count: number): number {
  const rough = range / Math.max(1, count);
  const pow = Math.pow(10, Math.floor(Math.log10(rough || 1)));
  const norm = rough / pow;
  let step: number;
  if (norm <= 1) step = 1;
  else if (norm <= 2) step = 2;
  else if (norm <= 2.5) step = 2.5;
  else if (norm <= 5) step = 5;
  else step = 10;
  return step * pow;
}

function makeScale(minIn: number, maxIn: number, count = 4, includeZero = false): Scale {
  let min = Number.isFinite(minIn) ? minIn : 0;
  let max = Number.isFinite(maxIn) ? maxIn : 1;
  if (includeZero) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  if (min === max) {
    if (min === 0) max = 1;
    else if (min > 0) min = 0;
    else max = 0;
  }
  const step = niceStep(max - min, count);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  const n = Math.max(1, Math.round((hi - lo) / step));
  for (let i = 0; i <= n; i++) ticks.push(Number((lo + i * step).toPrecision(12)));
  return { lo, hi, ticks };
}

function showEvery(n: number, maxLabels: number): number {
  return Math.max(1, Math.ceil(n / Math.max(1, maxLabels)));
}

const W = 720;
const H = 340;
const L = 54;
const R = 16;
const T = 16;
const B = 42;
const PW = W - L - R;

function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <div className="chart-legend">
      {items.map((it, i) => (
        <span key={i} className="chart-legend-item">
          <i style={{ background: it.color }} />
          <span>{it.label}</span>
          {it.value && <em>{it.value}</em>}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* XY charts: line, area, bar                                          */
/* ------------------------------------------------------------------ */

function XYChart({ spec }: { spec: ChartSpec }) {
  const n = spec.x.length || Math.max(...spec.series.map((s) => s.values.length), 0);
  if (!n) return <div className="chart-error">no data points</div>;
  const opts = spec.type === 'bar' || spec.type === 'area';
  const all = spec.series.flatMap((s) => s.values.slice(0, n));
  const scale = makeScale(Math.min(...all), Math.max(...all), 4, opts);
  const plotBottom = H - B;
  const plotH = plotBottom - T;
  const y = (v: number) => T + ((scale.hi - v) / (scale.hi - scale.lo)) * plotH;
  const xForLine = (i: number) => (n === 1 ? L + PW / 2 : L + (i / (n - 1)) * PW);
  const band = PW / n;
  const step = showEvery(n, 8);
  const zeroY = scale.lo <= 0 && scale.hi >= 0 ? y(0) : plotBottom;

  return (
    <div className="chart-canvas">
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={spec.title || 'chart'}>
        {scale.ticks.map((tv, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(tv)} y2={y(tv)} className="chart-grid" />
            <text x={L - 9} y={y(tv) + 3} textAnchor="end" className="chart-tick">
              {formatValue(tv, spec.yFormat)}
            </text>
          </g>
        ))}
        {spec.type === 'bar' &&
          spec.series.map((s, si) => {
            const groupInner = band * 0.72;
            const barW = Math.max(3, groupInner / spec.series.length);
            const startInBand = (band - groupInner) / 2;
            return (
              <g key={si}>
                {s.values.slice(0, n).map((v, i) => {
                  const cx = L + i * band + startInBand + si * barW + barW / 2;
                  const top = Math.min(y(v), zeroY);
                  const h = Math.max(1, Math.abs(y(v) - zeroY));
                  return (
                    <rect
                      key={i}
                      x={cx - barW * 0.42}
                      y={top}
                      width={Math.max(2, barW * 0.84)}
                      height={h}
                      rx={1.6}
                      fill={PALETTE[si % PALETTE.length]}
                      opacity={0.92}
                    >
                      <title>{`${spec.x[i] ?? i + 1} · ${s.name}: ${formatValue(v, spec.yFormat)}`}</title>
                    </rect>
                  );
                })}
              </g>
            );
          })}

        {(spec.type === 'line' || spec.type === 'area') &&
          spec.series.map((s, si) => {
            const color = PALETTE[si % PALETTE.length];
            const pts = s.values.slice(0, n).map((v, i) => ({ x: xForLine(i), y: y(v), v }));
            const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
            return (
              <g key={si}>
                {spec.type === 'area' && pts.length > 0 && (
                  <path
                    d={`${d} L${pts[pts.length - 1].x.toFixed(1)},${zeroY.toFixed(1)} L${pts[0].x.toFixed(1)},${zeroY.toFixed(1)} Z`}
                    fill={color}
                    opacity={0.11}
                  />
                )}
                <path d={d} fill="none" stroke={color} strokeWidth={1.9} strokeLinejoin="round" strokeLinecap="round" />
                {pts.map((p, i) => (
                  <g key={i}>
                    <circle cx={p.x} cy={p.y} r={2.8} fill={color} stroke="#fff" strokeWidth={1.2} />
                    <circle cx={p.x} cy={p.y} r={8} fill="transparent">
                      <title>{`${spec.x[i] ?? i + 1} · ${s.name}: ${formatValue(p.v, spec.yFormat)}`}</title>
                    </circle>
                  </g>
                ))}
              </g>
            );
          })}

        <line x1={L} x2={W - R} y1={plotBottom} y2={plotBottom} className="chart-axis" />

        {spec.x.slice(0, n).map((label, i) => {
          if (i % step !== 0 && i !== n - 1 && n > 8) return null;
          const x = spec.type === 'bar' ? L + i * band + band / 2 : xForLine(i);
          return (
            <text key={i} x={x} y={H - B + 18} textAnchor="middle" className="chart-tick">
              {String(label).length > 12 ? String(label).slice(0, 11) + '…' : label}
            </text>
          );
        })}
      </svg>
      <Legend
        items={spec.series.map((s, i) => ({ label: s.name, color: PALETTE[i % PALETTE.length] }))}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Candlestick / OHLC                                                  */
/* ------------------------------------------------------------------ */

function CandleChart({ spec }: { spec: ChartSpec }) {
  const candles = spec.candles;
  const n = candles.length;
  const hasVol = candles.some((c) => typeof c.volume === 'number' && c.volume > 0);
  const priceTop = T;
  const priceBottom = hasVol ? 244 : H - B;
  const priceH = priceBottom - priceTop;
  const volTop = 258;
  const volBottom = H - B;
  const scale = makeScale(
    Math.min(...candles.map((c) => c.low)),
    Math.max(...candles.map((c) => c.high)),
    4,
    false,
  );
  const y = (v: number) => priceTop + ((scale.hi - v) / (scale.hi - scale.lo)) * priceH;
  const band = PW / n;
  const cw = Math.max(3, Math.min(20, band * 0.62));
  const maxVol = hasVol ? Math.max(...candles.map((c) => c.volume ?? 0), 1) : 1;
  const step = showEvery(n, 8);

  return (
    <div className="chart-canvas">
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={spec.title || 'candlestick chart'}>
        {scale.ticks.map((tv, i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y(tv)} y2={y(tv)} className="chart-grid" />
            <text x={L - 9} y={y(tv) + 3} textAnchor="end" className="chart-tick">
              {formatValue(tv, spec.yFormat)}
            </text>
          </g>
        ))}

        {candles.map((c, i) => {
          const cx = L + (i + 0.5) * band;
          const up = c.close >= c.open;
          const color = up ? UP : DOWN;
          const yO = y(c.open);
          const yC = y(c.close);
          const top = Math.min(yO, yC);
          const h = Math.max(1.4, Math.abs(yO - yC));
          return (
            <g key={i}>
              <line x1={cx} x2={cx} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth={1.15} />
              <rect
                x={cx - cw / 2}
                y={top}
                width={cw}
                height={h}
                fill={up ? '#fbfaf8' : color}
                stroke={color}
                strokeWidth={1.1}
              />
              {hasVol && c.volume !== undefined && (
                <rect
                  x={cx - cw / 2}
                  y={volBottom - (c.volume / maxVol) * (volBottom - volTop)}
                  width={cw}
                  height={Math.max(1, (c.volume / maxVol) * (volBottom - volTop))}
                  fill={color}
                  opacity={0.24}
                />
              )}
              <rect x={cx - band / 2} y={priceTop} width={band} height={priceBottom - priceTop} fill="transparent">
                <title>
                  {`${c.date}\nopen ${c.open} · high ${c.high}\nlow ${c.low} · close ${c.close}${
                    c.volume !== undefined ? `\nvol ${c.volume}` : ''
                  }`}
                </title>
              </rect>
            </g>
          );
        })}

        <line x1={L} x2={W - R} y1={priceBottom} y2={priceBottom} className="chart-axis" />
        {hasVol && (
          <>
            <line x1={L} x2={W - R} y1={volTop - 6} y2={volTop - 6} className="chart-grid" />
            <text x={L - 9} y={volTop + 4} textAnchor="end" className="chart-tick">
              vol
            </text>
          </>
        )}

        {candles.map((c, i) => {
          if (i % step !== 0 && i !== n - 1 && n > 8) return null;
          const ctx = L + (i + 0.5) * band;
          const label = String(c.date);
          return (
            <text key={i} x={ctx} y={H - B + 18} textAnchor="middle" className="chart-tick">
              {label.length > 11 ? label.slice(0, 10) + '…' : label}
            </text>
          );
        })}
      </svg>
      <Legend
        items={[
          { label: 'up', color: UP },
          { label: 'down', color: DOWN },
        ]}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pie / donut                                                         */
/* ------------------------------------------------------------------ */

function PieChart({ spec }: { spec: ChartSpec }) {
  const series = spec.series[0];
  const values = (series?.values ?? []).map((v) => Math.max(0, v));
  const total = values.reduce((a, b) => a + b, 0);
  if (!series || !values.length || total <= 0) {
    return <div className="chart-error">pie charts need positive values in the first series.</div>;
  }
  const cx = 120;
  const cy = 120;
  const r = 92;
  const inner = 54;
  let angle = -Math.PI / 2;
  const slices = values.map((v, i) => {
    const a = (v / total) * Math.PI * 2;
    const start = angle;
    const end = angle + a;
    angle = end;
    const x1 = cx + r * Math.cos(start);
    const y1 = cy + r * Math.sin(start);
    const x2 = cx + r * Math.cos(end);
    const y2 = cy + r * Math.sin(end);
    const ix2 = cx + inner * Math.cos(end);
    const iy2 = cy + inner * Math.sin(end);
    const ix1 = cx + inner * Math.cos(start);
    const iy1 = cy + inner * Math.sin(start);
    const large = a > Math.PI ? 1 : 0;
    const pct = (v / total) * 100;
    const path =
      values.length === 1
        ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} L ${cx - 0.01} ${cy - inner} A ${inner} ${inner} 0 1 0 ${cx} ${cy - inner} Z`
        : `M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${ix2} ${iy2} A ${inner} ${inner} 0 ${large} 0 ${ix1} ${iy1} Z`;
    return { v, pct, path, color: PALETTE[i % PALETTE.length], label: spec.x[i] ?? `slice ${i + 1}` };
  });

  return (
    <div className="chart-pie">
      <svg className="chart-pie-svg" viewBox="0 0 240 240" role="img" aria-label={spec.title || 'pie chart'}>
        {slices.map((s, i) => (
          <path key={i} d={s.path} fill={s.color} stroke="#fbfaf8" strokeWidth={1.5}>
            <title>{`${s.label}: ${formatValue(s.v, spec.yFormat)} (${trimZero(s.pct, 1)}%)`}</title>
          </path>
        ))}
        <text x={cx} y={cy - 2} textAnchor="middle" className="chart-center-value">
          {formatValue(total, spec.yFormat)}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" className="chart-center-label">
          {series.name}
        </text>
      </svg>
      <div className="chart-pie-legend">
        {slices.map((s, i) => (
          <div key={i} className="chart-pie-row">
            <i style={{ background: s.color }} />
            <span className="chart-pie-name">{s.label}</span>
            <span className="chart-pie-val">{formatValue(s.v, spec.yFormat)}</span>
            <em>{trimZero(s.pct, 1)}%</em>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartView({ spec }: { spec: ChartSpec }) {
  if (spec.type === 'candlestick') return <CandleChart spec={spec} />;
  if (spec.type === 'pie') return <PieChart spec={spec} />;
  return <XYChart spec={spec} />;
}

/* ------------------------------------------------------------------ */
/* Chart block (header + type switcher + edit)                         */
/* ------------------------------------------------------------------ */

export function ChartBlock({
  text,
  editable = true,
  onEdit,
  onTypeChange,
}: {
  text: string;
  editable?: boolean;
  onEdit?: () => void;
  onTypeChange?: (type: ChartType) => void;
}) {
  const parsed = parseChart(text);
  if (!parsed.spec) {
    return (
      <div className="chart-error">
        <strong>chart needs a fix</strong>
        <span>{parsed.error}</span>
      </div>
    );
  }
  const spec = parsed.spec;
  const xyTypes: ChartType[] = ['line', 'area', 'bar', 'pie'];
  return (
    <div className="chart-block">
      <div className="chart-head">
        <div className="chart-title">{spec.title || 'untitled chart'}</div>
        {editable && (
          <div className="chart-tools" data-no-sel>
            {spec.type === 'candlestick' ? (
              <span className="chart-type-tag">candles</span>
            ) : (
              xyTypes.map((t) => (
                <button
                  key={t}
                  className={`chart-type-btn ${spec.type === t ? 'active' : ''}`}
                  title={`switch to ${t}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onTypeChange?.(t);
                  }}
                >
                  {CHART_TYPE_LABELS[t]}
                </button>
              ))
            )}
            <button
              className="chart-tool-edit"
              title="Edit chart data"
              onClick={(e) => {
                e.stopPropagation();
                onEdit?.();
              }}
            >
              <Pencil size={11} strokeWidth={1.8} />
              edit
            </button>
          </div>
        )}
      </div>
      <ChartView spec={spec} />
    </div>
  );
}
