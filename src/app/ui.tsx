import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import type { GameId } from '../games/ids';
import { go } from './router';

/** 2枚の版がズレて刷られたボタン。押すと版がぴたりと合う */
export function Btn({ children, quiet, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { quiet?: boolean }) {
  return (
    <button type="button" className={`${quiet ? 'btn-quiet' : 'btn'} ${className}`} {...rest}>
      <span>{children}</span>
    </button>
  );
}

/** ズレ量つきのロゴ。shift は px */
export function Logo({ shift, size }: { shift: number; size: number }) {
  return (
    <span className="logo" style={{ fontSize: size, '--shift': `${shift}px` } as CSSProperties}>
      <span aria-hidden="true">ズレトレ</span>
      <span>ズレトレ</span>
    </span>
  );
}

const P = 'var(--pink)';
const B = 'var(--blue)';
const Y = 'var(--yellow)';

const ART: Record<GameId, { blue: ReactNode; pink: ReactNode }> = {
  clock: {
    blue: <circle cx="24" cy="24" r="18" fill={B} />,
    pink: <path d="M24 24V4a20 20 0 0 1 17.3 30z" fill={P} />,
  },
  cups: {
    blue: <path d="M11 22h26l-2.5 20h-21z" fill={B} />,
    pink: <path d="M8 6l4.5 36h23L40 6" fill="none" stroke={P} strokeWidth="5" strokeLinejoin="round" strokeLinecap="round" />,
  },
  sound: {
    blue: <path d="M4 34C12 34 12 10 20 10s8 24 15 24 6-14 9-14" fill="none" stroke={B} strokeWidth="6" strokeLinecap="round" />,
    pink: <path d="M4 38C13 34 13 16 20 14s9 14 15 14 6-12 9-18" fill="none" stroke={P} strokeWidth="6" strokeLinecap="round" />,
  },
  rhythm: {
    blue: <path d="M8 8v24M20 8v24M27 8v24M41 8v24" stroke={B} strokeWidth="6" strokeLinecap="round" />,
    pink: <path d="M8 16v24M18 16v24M29 16v24M39 16v24" stroke={P} strokeWidth="6" strokeLinecap="round" />,
  },
  color: {
    blue: (
      <>
        <circle cx="31" cy="18" r="13" fill={B} />
        <circle cx="24" cy="31" r="13" fill={Y} />
      </>
    ),
    pink: <circle cx="17" cy="18" r="13" fill={P} />,
  },
  ghost: {
    blue: (
      <>
        <path d="M5 40L20 12l9 13" fill="none" stroke={B} strokeWidth="3.5" strokeDasharray="1 7" strokeLinecap="round" />
        <circle cx="33" cy="30" r="10" fill={B} />
      </>
    ),
    pink: <circle cx="36" cy="26" r="10" fill={P} />,
  },
  balance: {
    blue: <path d="M6 20C6 8 20 4 28 9s16 4 15 13-9 11-19 10S6 31 6 20z" fill={B} />,
    pink: <path d="M24 26l10 18H14z" fill={P} />,
  },
  cut: {
    blue: <path d="M8 24C6 12 18 5 27 7s16 9 14 20-11 15-20 14S10 36 8 24z" fill={B} />,
    pink: <path d="M30 3L18 45" stroke={P} strokeWidth="6" strokeLinecap="round" />,
  },
  path: {
    blue: <path d="M8 40C4 26 20 30 20 20S10 8 22 6s22 6 16 16-10 8-4 18" fill="none" stroke={B} strokeWidth="6" strokeLinecap="round" />,
    pink: (
      <>
        <circle cx="8" cy="40" r="6" fill={P} />
        <circle cx="35" cy="41" r="6" fill={P} />
      </>
    ),
  },
  firefly: {
    blue: (
      <g fill={B}>
        <circle cx="12" cy="12" r="5" />
        <circle cx="34" cy="20" r="5" />
        <circle cx="18" cy="37" r="5" />
      </g>
    ),
    pink: (
      <g fill={P}>
        <circle cx="25" cy="8" r="5" />
        <circle cx="21" cy="23" r="5" />
        <circle cx="39" cy="35" r="5" />
        <circle cx="8" cy="27" r="5" />
      </g>
    ),
  },
};

export function GameIcon({ id, size = 48, shift = 1.5 }: { id: GameId; size?: number; shift?: number }) {
  return (
    <svg className="game-icon" width={size} height={size} viewBox="-3 -3 54 54" aria-hidden="true">
      <g transform={`translate(${shift} ${shift * 0.6})`}>{ART[id].blue}</g>
      <g transform={`translate(${-shift} ${-shift * 0.6})`}>{ART[id].pink}</g>
    </svg>
  );
}

/** レベルと、次のレベルまでの進みぐあい */
export function LevelBar({ level }: { level: number }) {
  return (
    <span className="level" role="img" aria-label={`レベル${Math.floor(level)}`}>
      <i>Lv.{Math.floor(level)}</i>
      <i className="bar">
        <i style={{ width: `${level >= 10 ? 100 : (level % 1) * 100}%` }} />
      </i>
    </span>
  );
}

const TABS = [
  ['', 'あそぶ'],
  ['prints', '作品集'],
  ['manual', 'トリセツ'],
  ['settings', '設定'],
] as const;

export function Shell({ tab, children }: { tab: (typeof TABS)[number][0]; children: ReactNode }) {
  return (
    <div className="shell">
      <main>{children}</main>
      <nav className="tabs">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-current={id === tab ? 'page' : undefined} onClick={() => go(id)}>
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
