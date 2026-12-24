// Small building blocks shared by the profile tabs.
import { numLang } from '../../utils/num';
import { Ico } from '../../ui/icons';
import { withAlpha } from '../../ui/alpha';
import React from 'react';
import { Language } from '../../types';
import { useUi } from '../../ui/context';

export const WIN = '#5ce096';
export const DRAW = '#7aa7e0';
export const LOSS = '#e86a6a';

export const MODE_COLOR = {
  campaign: '#f5d16c',
  free: '#6fc3ff',
  journey: '#62e0b8',
} as const;

export const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
export const fmt = (n: number) => Math.round(n).toLocaleString(numLang.id);

export const L = (lang: Language, vi: string, en: string) => (lang === 'vi' ? vi : en);

/** "4 thắng, 1 thua": wins and losses in words. */
export const wl = (lang: Language, w: number, l: number, d = 0) =>
  lang === 'vi' ? `${w} thắng, ${l} thua${d ? `, ${d} hòa` : ''}` : `${w} won, ${l} lost${d ? `, ${d} drawn` : ''}`;

/** A title that starts with a sign ("🏆 ..."): the sign as a picture in its own colour. */
export const lead = (x: React.ReactNode): React.ReactNode => {
  const m = typeof x === 'string' && x.match(/^([\p{Extended_Pictographic}\u2600-\u27bf])\s+(.*)$/su);
  return m ? (
    <>
      <Ico e={m[1]} /> {m[2]}
    </>
  ) : (
    x
  );
};

/** A stone panel with a title row. */
export const Panel: React.FC<{
  title?: React.ReactNode;
  right?: React.ReactNode;
  accent?: string;
  children: React.ReactNode;
  style?: React.CSSProperties;
  gold?: boolean;
}> = ({ title, right, accent, children, style, gold }) => {
  return (
  <div
    className={`stone-panel ${gold ? 'gold-frame' : ''} up-panel`}
    style={{
      padding: '9px 11px',
      display: 'flex',
      flexDirection: 'column',
      gap: 8,
      minWidth: 0,
      borderTop: accent ? `2px solid ${accent}` : undefined,
      ...style,
    }}
  >
    {(title || right) && (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, minWidth: 0 }}>
        <div
          className="gold-title"
          style={{ fontSize: 13.5, letterSpacing: 0.4, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}
        >
          {lead(title)}
        </div>
        {right && <div style={{ flexShrink: 0, display: 'flex', gap: 5, alignItems: 'center' }}>{right}</div>}
      </div>
    )}
    {children}
  </div>
  );
};

/** One number with a label. */
export const Stat: React.FC<{
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  color?: string;
  icon?: string;
  title?: string;
  big?: boolean;
}> = ({ label, value, sub, color = 'var(--pf-ink, #f3e7cf)', icon, title, big }) => {
  return (
  <div
    className="up-stat"
    title={title}
    style={{
      background: 'var(--pf-box, rgba(13, 10, 8, 0.82))',
      border: '1px solid var(--pf-line, #352918)',
      borderRadius: 6,
      padding: big ? '7px 9px' : '5px 8px',
      minWidth: 0,
      display: 'flex',
      flexDirection: 'column',
      gap: 1,
    }}
  >
    <div style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
      {icon && (
        <>
          <Ico e={icon} />{' '}
        </>
      )}
      {label}
    </div>
    <div
      style={{
        fontSize: big ? 17 : 13.5,
        fontWeight: 800,
        fontFamily: 'var(--font-mono)',
        color,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        lineHeight: 1.2,
      }}
    >
      {value}
    </div>
    {sub !== undefined && sub !== null && sub !== '' && (
      <div style={{ fontSize: 12, color: 'var(--pf-soft, #cdbfa6)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</div>
    )}
  </div>
  );
};

/** A grid of Stat tiles: as many as fit, or `cols` in a row (so that no row stays half empty). */
export const StatGrid: React.FC<{ min?: number; cols?: number; children: React.ReactNode }> = ({ min = 108, cols, children }) => {
  const fit = useUi() !== 'classic' ? 'auto-fit' : 'auto-fill';
  return (
    <div className="up-stats" style={{ display: 'grid', gridTemplateColumns: cols ? `repeat(${cols}, minmax(0, 1fr))` : `repeat(${fit}, minmax(${min}px, 1fr))`, gap: 6 }}>
      {children}
    </div>
  );
};

/** How much of something is done: one arc, "3/5" in the middle. */
export const DoneRing: React.FC<{ v: number; max: number; size?: number; label?: string; color: string }> = ({ v, max, size = 74, label, color }) => {
  const stroke = Math.max(6, Math.round(size / 9));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="up-ring" style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--pf-well, #241c13)" strokeWidth={stroke} />
        {v > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeDasharray={`${(Math.min(v, max) / max) * c} ${c}`} />}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1.05 }}>
        <span style={{ fontSize: size >= 70 ? 17 : 14, fontWeight: 900, fontFamily: 'var(--font-mono)', color: v > 0 ? color : 'var(--pf-dim, #8d7f68)' }}>
          {v}/{max}
        </span>
        {label && <span style={{ fontSize: size >= 70 ? 12 : 11, color: 'var(--text-muted)', marginTop: 1 }}>{label}</span>}
      </div>
    </div>
  );
};

/** Win rate ring: wins, draws and losses as arcs, the rate in the middle. */
export const Ring: React.FC<{ w: number; d?: number; l: number; size?: number; label?: string; color?: string }> = ({
  w,
  d = 0,
  l,
  size = 74,
  label,
  color,
}) => {
  const total = w + d + l;
  const stroke = Math.max(6, Math.round(size / 9));
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const segs = total > 0 ? [
    { v: w, col: WIN },
    { v: d, col: DRAW },
    { v: l, col: LOSS },
  ] : [];
  let offset = 0;
  const rate = pct(w, total);
  return (
    <div className="up-ring" style={{ position: 'relative', width: size, height: size, flexShrink: 0 }} >
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--pf-well, #241c13)" strokeWidth={stroke} />
        {segs.map((sg, i) => {
          if (sg.v <= 0) return null;
          const len = (sg.v / total) * c;
          // 2px gap between arcs when there is more than one
          const gap = segs.filter((x) => x.v > 0).length > 1 ? 2 : 0;
          const el = (
            <circle
              key={i}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={sg.col}
              strokeWidth={stroke}
              strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
              strokeDashoffset={-offset}
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          lineHeight: 1.05,
        }}
      >
        <span style={{ fontSize: size >= 70 ? 15 : 12, fontWeight: 900, fontFamily: 'var(--font-mono)', color: color ?? (total === 0 ? 'var(--pf-dim, #8d7f68)' : rate >= 50 ? '#8ef5aa' : '#ffd07d') }}>
          {total > 0 ? `${Math.round(rate)}%` : '—'}
        </span>
        {label && <span style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{label}</span>}
      </div>
    </div>
  );
};

/** Wins / draws / losses as one segmented bar. */
export const WLBar: React.FC<{ w: number; d?: number; l: number; h?: number }> = ({ w, d = 0, l, h = 8 }) => {
  const total = w + d + l;
  return (
    <div style={{ height: h, borderRadius: h / 2, overflow: 'hidden', background: 'var(--pf-well, #16110c)', border: '1px solid var(--pf-line, #3c2d18)', display: 'flex', gap: total > 0 ? 2 : 0 }}>
      {total > 0 && (
        <>
          {w > 0 && <div style={{ flex: w, background: WIN }} />}
          {d > 0 && <div style={{ flex: d, background: DRAW }} />}
          {l > 0 && <div style={{ flex: l, background: LOSS }} />}
        </>
      )}
    </div>
  );
};

/** A plain progress bar. */
export const Bar: React.FC<{ value: number; color?: string; h?: number; bg?: string }> = ({ value, color = 'var(--gold-bright)', h = 5, bg = 'var(--pf-well, #1a140e)' }) => (
  <div style={{ height: h, background: bg, borderRadius: h / 2, overflow: 'hidden', width: '100%', flexShrink: 1, minWidth: 0 }}>
    <div style={{ width: `${Math.max(0, Math.min(100, value))}%`, height: '100%', background: color, borderRadius: h / 2 }} />
  </div>
);

/** Character portrait; hides itself when the picture is missing. */
export const Portrait: React.FC<{ id: string; size?: number; border?: string; dim?: boolean; title?: string }> = ({
  id,
  size = 36,
  border = 'var(--gold-dark)',
  dim,
  title,
}) => (
  <div
    className="up-face"
    title={title}
    style={{
      width: size,
      height: size,
      borderRadius: 6,
      border: `1px solid ${border}`,
      background: 'var(--pf-well, #1a140e)',
      overflow: 'hidden',
      flexShrink: 0,
      filter: dim ? 'grayscale(0.85) brightness(0.6)' : undefined,
    }}
  >
    <img
      src={`goat://characters/${id}.png`}
      alt=""
      draggable={false}
      onError={(e) => {
        (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
      }}
      style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }}
    />
  </div>
);

/** Last results as small squares, newest on the right. */
export const FormDots: React.FC<{ results: ('W' | 'L' | 'D')[]; size?: number }> = ({ results, size = 11 }) => (
  <div style={{ display: 'flex', gap: 3, flexWrap: 'wrap' }}>
    {results.map((r, i) => (
      <span
        key={i}
        title={r}
        style={{
          width: size,
          height: size,
          borderRadius: 3,
          background: r === 'W' ? WIN : r === 'D' ? DRAW : LOSS,
          fontSize: size - 3,
          lineHeight: `${size}px`,
          textAlign: 'center',
          color: '#10140f',
          fontWeight: 900,
          fontFamily: 'var(--font-mono)',
        }}
      >
        {size >= 13 ? (r === 'W' ? '✓' : r === 'L' ? '×' : '=') : ''}
      </span>
    ))}
  </div>
);

/** Small vertical bar chart: one bar per value, labels under some bars. */
export const MiniBars: React.FC<{
  values: number[];
  labels?: (string | null)[];
  titles?: string[];
  color?: string;
  highlight?: number;
  height?: number;
}> = ({ values, labels, titles, color = 'var(--gold-mid)', highlight, height = 56 }) => {
  const max = Math.max(1, ...values);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height }}>
        {values.map((v, i) => (
          <div
            key={i}
            title={titles?.[i] ?? String(v)}
            style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', alignItems: 'flex-end' }}
          >
            <div
              style={{
                width: '100%',
                height: v > 0 ? `${Math.max(6, (v / max) * 100)}%` : 2,
                background: v > 0 ? (i === highlight ? '#ffe07d' : color) : 'var(--pf-well, #2a2117)',
                borderRadius: '3px 3px 0 0',
              }}
            />
          </div>
        ))}
      </div>
      {labels && (
        <div style={{ display: 'flex', gap: 2 }}>
          {labels.map((lb, i) => (
            <div key={i} style={{ flex: 1, minWidth: 0, fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'visible' }}>
              {lb ?? ''}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/** One label / value line. */
export const Row: React.FC<{ k: React.ReactNode; v: React.ReactNode; color?: string }> = ({ k, v, color }) => (
  <div className="up-row" style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13, color: 'var(--pf-soft, #dcd0b8)', minWidth: 0 }}>
    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{lead(k)}</span>
    <strong style={{ fontFamily: 'var(--font-mono)', color: color ?? 'var(--pf-ink, #f3e7cf)', flexShrink: 0 }}>{v}</strong>
  </div>
);

/** "Did you know" lines. */
export const Facts: React.FC<{ items: { icon: string; text: React.ReactNode }[] }> = ({ items }) => (
  <div className="up-facts" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
    {items.map((it, i) => (
      <div key={i} style={{ display: 'flex', gap: 7, alignItems: 'flex-start', fontSize: 13, color: 'var(--pf-soft, #e2d6bf)', lineHeight: 1.4 }}>
        <span style={{ width: 18, fontSize: 15, textAlign: 'center', flexShrink: 0 }}><Ico e={it.icon} /></span>
        <span style={{ minWidth: 0 }}>{it.text}</span>
      </div>
    ))}
  </div>
);

export const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '14px 6px', textAlign: 'center', lineHeight: 1.45 }}>{children}</div>
);

/** Muted note that detailed numbers only start with this version. */
export const SinceNote: React.FC<{ lang: Language }> = ({ lang }) => (
  <div style={{ fontSize: 12, color: 'var(--pf-dim, #9c8d74)', fontStyle: 'italic' }}>
    {L(lang, '* Số liệu chi tiết được ghi từ bản cập nhật này.', '* Detailed numbers are recorded from this update on.')}
  </div>
);

/** Two-column responsive grid. */
export const Cols: React.FC<{ min?: number; children: React.ReactNode }> = ({ min = 280, children }) => (
  <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 9 }}>{children}</div>
);

/** A named entity (portrait + name + record) with a coloured caption. */
export const Spotlight: React.FC<{
  caption: string;
  color: string;
  id?: string;
  name?: string;
  line?: React.ReactNode;
  empty: string;
}> = ({ caption, color, id, name, line, empty }) => (
  <div
    style={{
      background: 'var(--pf-box, rgba(13,10,8,0.82))',
      border: `1px solid ${withAlpha(color, '55')}`,
      borderRadius: 6,
      padding: 7,
      display: 'flex',
      alignItems: 'center',
      gap: 8,
      minWidth: 0,
    }}
  >
    {id ? (
      <>
        <Portrait id={id} size={38} border={color} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11.5, color, fontWeight: 800, letterSpacing: 0.3 }}>{caption}</div>
          <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--pf-ink, #f3e7cf)', lineHeight: 1.15 }}>{name}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{line}</div>
        </div>
      </>
    ) : (
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11.5, color, fontWeight: 800 }}>{caption}</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{empty}</div>
      </div>
    )}
  </div>
);

export function resultLetter(winner: string): 'W' | 'L' | 'D' {
  return winner === 'player' ? 'W' : winner === 'draw' ? 'D' : 'L';
}

export function hourLabel(h: number): string {
  return `${h}h`;
}

/** "3 giờ 12 phút" / "45 phút" from milliseconds. */
export function formatMs(ms: number, lang: Language): string {
  const min = Math.round(ms / 60000);
  if (min < 60) return lang === 'vi' ? `${min} phút` : `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h >= 48) {
    const d = Math.floor(h / 24);
    return lang === 'vi' ? `${d} ngày ${h % 24}g` : `${d}d ${h % 24}h`;
  }
  return lang === 'vi' ? `${h} giờ ${m} phút` : `${h}h ${m}m`;
}

/** Days between an ISO date and now (at least 1). */
export function daysSince(iso?: string): number {
  if (!iso) return 1;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return 1;
  return Math.max(1, Math.ceil((Date.now() - t) / 86400000));
}
