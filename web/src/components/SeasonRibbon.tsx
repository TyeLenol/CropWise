import {useMemo, useState} from 'react';
import type {Climate} from '../types';
import {intlLocale, useLanguage} from '../i18n';
import {useWidth} from './useWidth';

/**
 * A 12-month calendar of the farm's year: typical monthly rain as bars,
 * the rainy growing seasons as shaded bands, where planting starts, and today.
 *
 * Everything drawn comes from the climate record (NASA POWER monthly normals).
 * Nothing is estimated here; a month without a value draws no bar.
 */

const PAD_L = 34;
const PAD_R = 8;
const BAND_H = 22; // season label row
const TOP = BAND_H + 8;
const PLOT_H = 96;
const AXIS_H = 22;
const H = TOP + PLOT_H + AXIS_H;

function niceMax(v: number) {
  if (v <= 0) return 100;
  const step = v > 300 ? 100 : 50;
  return Math.ceil(v / step) * step;
}

type Props = {
  climate: Climate;
  /** Crop or note to print inside each season band, by season id (e.g. the plan's first-year crops). */
  bandLabels?: Record<number, string>;
  /** Smaller version for Home: no table toggle. */
  compact?: boolean;
  title?: string;
  className?: string;
};

export function SeasonRibbon({climate, bandLabels, compact, title = 'Your farm year', className = ''}: Props) {
  const language = useLanguage();
  const locale = intlLocale(language);
  const [hover, setHover] = useState<number | null>(null);
  const [plotRef, W] = useWidth<HTMLDivElement>(720);
  const COL = (W - PAD_L - PAD_R) / 12;
  const BAR = Math.max(6, Math.min(24, COL - 10));
  const narrow = COL < 40;

  const months = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, {month: 'short'});
    const long = new Intl.DateTimeFormat(locale, {month: 'long'});
    return Array.from({length: 12}, (_, i) => {
      const d = new Date(2024, i, 15);
      const row = climate.monthly.find(m => m.month === i + 1);
      return {
        n: i + 1,
        short: fmt.format(d),
        long: long.format(d),
        rain: typeof row?.PRECTOTCORR === 'number' ? row.PRECTOTCORR : null,
        temp: typeof row?.T2M === 'number' ? row.T2M : null,
      };
    });
  }, [climate.monthly, locale]);

  const seasons = climate.seasons.seasons;
  const seasonOf = (m: number) => seasons.findIndex(s => s.months.includes(m));
  const lull = new Set(climate.seasons.rainfall_lull_months || []);
  const bandRuns: {from: number; to: number; start: boolean}[] = [];
  for (let i = 0; i < 12; i++) {
    const si = seasonOf(i + 1);
    if (si < 0) continue;
    const last = bandRuns[bandRuns.length - 1];
    if (last && last.to === i - 1 && seasonOf(last.to + 1) === si) last.to = i;
    else bandRuns.push({from: i, to: i, start: seasons[si].months[0] === i + 1});
  }

  const max = niceMax(Math.max(0, ...months.map(m => m.rain ?? 0)));
  const y = (v: number) => TOP + PLOT_H - (v / max) * PLOT_H;
  const ticks = [0, max / 2, max];

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const todayX = PAD_L + (now.getMonth() + (now.getDate() - 0.5) / daysInMonth) * COL;
  const todaySeason = seasonOf(now.getMonth() + 1);

  // Plain-language summary for screen readers and the caption.
  const seasonText = seasons.length
    ? seasons.map(s => `${s.label}: ${s.start_name} to ${s.end_name}`).join('; ')
    : 'No clear rainy season was found in the climate record.';
  const nowText =
    todaySeason >= 0
      ? `Today falls in ${seasons[todaySeason].label}.`
      : 'Today falls outside the rainy seasons.';

  const h = hover !== null ? months[hover] : null;
  const savedCopy = climate.warnings?.find(w => w.includes('saved copy'))?.match(/downloaded ([\d-, ]+)/)?.[1];

  return (
    <figure className={`season-ribbon ${compact ? 'is-compact' : ''} ${className}`}>
      <figcaption className="season-ribbon-head">
        <strong>{title}</strong>
        <span>{nowText}</span>
      </figcaption>
      <div className="season-ribbon-plot" ref={plotRef} onPointerLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Typical rain by month. ${seasonText}. ${nowText}`}>
          {/* Season bands: one wash per run of consecutive months (a season can wrap past December). */}
          {bandRuns.map(r => {
            const x = PAD_L + r.from * COL + 2;
            const w = (r.to - r.from + 1) * COL - 4;
            return (
              <g key={`band-${r.from}`}>
                <rect className="sr-band" x={x} y={0} width={w} height={TOP + PLOT_H} rx={6} />
                {r.start && <rect className="sr-plant" x={x} y={TOP + PLOT_H + 1} width={Math.min(COL - 4, 28)} height={3} rx={1.5} />}
              </g>
            );
          })}
          {seasons.map((s, si) => {
            const first = s.months[0];
            if (!first) return null;
            const x = PAD_L + (first - 1) * COL + 8;
            const room = s.months.length * COL - 16;
            const name = s.label || `Season ${si + 1}`;
            const left = Math.floor((room - name.length * 7.2 - 6) / 6.4);
            const raw = bandLabels?.[s.id];
            const extra = raw && left >= 4 ? (raw.length > left ? `${raw.slice(0, left - 1)}…` : raw) : undefined;
            return (
              <text key={`label-${s.id}`} className="sr-band-label" x={x} y={15}>
                <tspan className="sr-band-name">{name}</tspan>
                {extra && <tspan className="sr-band-extra" dx={6}>{extra}</tspan>}
              </text>
            );
          })}

          {/* Recessive grid and ticks */}
          {ticks.map(t => (
            <g key={`tick-${t}`}>
              <line className="sr-grid" x1={PAD_L} x2={W - PAD_R} y1={y(t)} y2={y(t)} />
              <text className="sr-tick" x={PAD_L - 6} y={y(t) + 4} textAnchor="end">{Math.round(t)}</text>
            </g>
          ))}

          {/* Rain bars: rounded at the top, square at the baseline */}
          {months.map((m, i) => {
            if (m.rain === null || m.rain <= 0) return null;
            const x = PAD_L + i * COL + (COL - BAR) / 2;
            const top = y(m.rain);
            const hgt = TOP + PLOT_H - top;
            const r = Math.min(4, hgt);
            return (
              <path
                key={`bar-${m.n}`}
                className={`sr-bar ${hover === i ? 'is-hover' : ''}`}
                d={`M${x},${TOP + PLOT_H} V${top + r} Q${x},${top} ${x + r},${top} H${x + BAR - r} Q${x + BAR},${top} ${x + BAR},${top + r} V${TOP + PLOT_H} Z`}
              />
            );
          })}

          {/* Month labels; drier spells get a small mark */}
          {months.map((m, i) => (
            <g key={`m-${m.n}`}>
              <text
                className={`sr-month ${m.n === now.getMonth() + 1 ? 'is-now' : ''}`}
                x={PAD_L + i * COL + COL / 2}
                y={TOP + PLOT_H + 16}
                textAnchor="middle"
              >
                {narrow ? m.short.slice(0, 1) : m.short}
              </text>
              {lull.has(m.n) && <circle className="sr-lull" cx={PAD_L + i * COL + COL / 2} cy={TOP + PLOT_H + 21} r={2} />}
            </g>
          ))}

          {/* Today */}
          <line className="sr-today" x1={todayX} x2={todayX} y1={TOP - 6} y2={TOP + PLOT_H} />
          <circle className="sr-today-dot" cx={todayX} cy={TOP - 6} r={4} />

          {/* Hit targets: whole month column, bigger than the bar */}
          {months.map((m, i) => (
            <rect
              key={`hit-${m.n}`}
              className="sr-hit"
              x={PAD_L + i * COL}
              y={0}
              width={COL}
              height={H}
              onPointerEnter={() => setHover(i)}
              onPointerDown={() => setHover(i)}
            />
          ))}
        </svg>
        {h && (
          <div
            className="sr-tooltip"
            style={{
              left: `${((PAD_L + (hover! + 0.5) * COL) / W) * 100}%`,
              // Sit beside the hovered month, never on top of its bar.
              transform: hover! < 6 ? `translateX(${COL / 2 + 6}px)` : `translateX(calc(-100% - ${COL / 2 + 6}px))`,
            }}
            role="status"
          >
            <strong>{h.long}</strong>
            <span>Rain: {h.rain === null ? 'no record' : `${Math.round(h.rain)} mm`}</span>
            <span>Average temperature: {h.temp === null ? 'no record' : `${h.temp.toFixed(1)}°C`}</span>
            {seasonOf(h.n) >= 0 && <span>{seasons[seasonOf(h.n)].label}</span>}
            {lull.has(h.n) && <span>Often a drier spell</span>}
          </div>
        )}
      </div>
      <ul className="season-ribbon-key" aria-hidden="true">
        <li><i className="k-bar" />Typical rain (mm)</li>
        {seasons.length > 0 && <li><i className="k-band" />Rainy season</li>}
        {seasons.length > 0 && <li><i className="k-plant" />Planting starts</li>}
        {lull.size > 0 && <li><i className="k-lull" />Drier spell</li>}
        <li><i className="k-today" />Today</li>
      </ul>
      <p className="data-source">
        Source: NASA POWER monthly averages, {climate.period}
        {savedCopy ? ` (saved copy, downloaded ${savedCopy})` : ''}
      </p>
      {!compact && (
        <details className="season-ribbon-table">
          <summary>See the numbers</summary>
          <table>
            <thead>
              <tr><th scope="col">Month</th><th scope="col">Rain (mm)</th><th scope="col">Avg temp (°C)</th><th scope="col">Season</th></tr>
            </thead>
            <tbody>
              {months.map(m => (
                <tr key={m.n}>
                  <th scope="row">{m.long}</th>
                  <td>{m.rain === null ? '–' : Math.round(m.rain)}</td>
                  <td>{m.temp === null ? '–' : m.temp.toFixed(1)}</td>
                  <td>{seasonOf(m.n) >= 0 ? seasons[seasonOf(m.n)].label : lull.has(m.n) ? 'Drier spell' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </figure>
  );
}
