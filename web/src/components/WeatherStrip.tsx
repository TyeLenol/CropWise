/**
 * Seven-day outlook as two small charts that share one day axis:
 * daily high temperature as a line, forecast rain as bars.
 * Two measures, two rows, never two y-scales on one plot.
 */

import {dayRainWord} from '../farmerWords';
import {useT} from '../i18n';
import {useWidth} from './useWidth';

export type StripDay = {
  date: string;
  highC?: number | null;
  lowC?: number | null;
  rainMm: number | null;
  rainProbability: number | null;
};

const TEMP_TOP = 18;
const TEMP_H = 40;
const RAIN_TOP = TEMP_TOP + TEMP_H + 20;
const RAIN_H = 44;
const H = RAIN_TOP + RAIN_H + 2;
const BAR = 22;

const ok = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);


export function WeatherStrip({
  days,
  selected,
  onSelect,
  dayName,
  updated,
  rainLabel = dayRainWord,
}: {
  days: StripDay[];
  selected: number;
  onSelect: (i: number) => void;
  dayName: (date: string, i: number) => string;
  updated?: string | null;
  /** Words for the day's rain in the day buttons' accessible names. */
  rainLabel?: (mm: number) => string;
}) {
  const t = useT();
  const list = days.slice(0, 7);
  const [ref, W] = useWidth<HTMLDivElement>(644);
  const COL = W / Math.max(1, list.length);
  const highs = list.map(d => d.highC).filter(ok);
  const tMin = highs.length ? Math.floor(Math.min(...highs) - 1) : 0;
  const tMax = highs.length ? Math.ceil(Math.max(...highs) + 1) : 1;
  const ty = (v: number) => TEMP_TOP + TEMP_H - ((v - tMin) / Math.max(1, tMax - tMin)) * TEMP_H;
  const rains = list.map(d => d.rainMm).filter(ok);
  const rMax = Math.max(10, ...rains);
  const ry = (v: number) => RAIN_TOP + RAIN_H - (v / rMax) * RAIN_H;
  const cx = (i: number) => i * COL + COL / 2;

  const hottest = highs.length ? list.findIndex(d => d.highC === Math.max(...highs)) : -1;
  const coolest = highs.length ? list.findIndex(d => d.highC === Math.min(...highs)) : -1;

  // Line through the days that have a value; a missing day breaks the line.
  const segments: string[] = [];
  let seg = '';
  list.forEach((d, i) => {
    if (ok(d.highC)) seg += `${seg ? 'L' : 'M'}${cx(i)},${ty(d.highC)} `;
    else if (seg) { segments.push(seg); seg = ''; }
  });
  if (seg) segments.push(seg);

  return (
    <div className="wx-strip" ref={ref}>
      <div className="wx-strip-head">
        <ul className="season-ribbon-key" aria-hidden="true">
          <li><i className="k-line" style={{width: 14, height: 0, borderTop: '2px solid var(--heat)'}} />{t('Daytime high')}</li>
          <li><i className="k-bar" />{t('Rain (taller bar, more rain)')}</li>
          <li>{t('Rain chance below each day')}</li>
        </ul>
        {updated && <span>{t('Updated {{time}}', {time: updated})}</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {list.map((d, i) => (
          <rect key={`c-${d.date}`} className={`wx-col ${i === selected ? 'is-active' : ''}`} x={i * COL + 2} y={0} width={COL - 4} height={H} rx={10} onClick={() => onSelect(i)} />
        ))}
        {segments.map((p, i) => <path key={`l-${i}`} className="wx-line" d={p} />)}
        {list.map((d, i) =>
          ok(d.highC) ? (
            <g key={`t-${d.date}`}>
              <circle className="wx-dot" cx={cx(i)} cy={ty(d.highC)} r={4} />
              {(i === hottest || i === coolest || i === selected) && (
                <text className="wx-val" x={cx(i)} y={ty(d.highC) - 9} textAnchor="middle">{Math.round(d.highC)}°</text>
              )}
            </g>
          ) : null
        )}
        <line className="wx-base" x1={0} x2={W} y1={RAIN_TOP + RAIN_H} y2={RAIN_TOP + RAIN_H} />
        {list.map((d, i) => {
          if (!ok(d.rainMm) || d.rainMm <= 0) return null;
          const x = cx(i) - BAR / 2;
          const top = Math.min(ry(d.rainMm), RAIN_TOP + RAIN_H - 2);
          const r = Math.min(4, RAIN_TOP + RAIN_H - top);
          return (
            <g key={`r-${d.date}`}>
              <path className="wx-bar" d={`M${x},${RAIN_TOP + RAIN_H} V${top + r} Q${x},${top} ${x + r},${top} H${x + BAR - r} Q${x + BAR},${top} ${x + BAR},${top + r} V${RAIN_TOP + RAIN_H} Z`} />
            </g>
          );
        })}
      </svg>
      <div className="wx-days" role="group" aria-label={t('sevenDayOutlook')} style={{gridTemplateColumns: `repeat(${list.length}, 1fr)`}}>
        {list.map((d, i) => {
          const name = dayName(d.date, i);
          const chance = ok(d.rainProbability) ? `${Math.round(d.rainProbability)}%` : '–';
          // Starts with the words on the button, so people who speak to their phone can say them.
          const label = [
            `${name} ${chance} ${t('rainChance')}`,
            ok(d.highC) ? `${t('High')} ${Math.round(d.highC)}°C` : null,
            ok(d.lowC) ? `${t('Low')} ${Math.round(d.lowC)}°C` : null,
            ok(d.rainMm) ? rainLabel(d.rainMm) : null,
          ].filter(Boolean).join(', ');
          return (
            <button key={d.date} type="button" aria-pressed={i === selected} aria-label={label} className={i === selected ? 'active' : ''} onClick={() => onSelect(i)}>
              <span className="wx-day-name">{name}</span>
              {' '}<small>{chance}</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
