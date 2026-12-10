import { useEffect, useState } from 'react';
import type { StockStatus } from '../types.ts';

export function AnimatedCounter({
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const start = display;
    const end = value;
    if (start === end) return;
    const duration = 520;
    const startTime = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setDisplay(start + (end - start) * eased);
      if (elapsed < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(end);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  const formatted =
    decimals > 0
      ? display.toLocaleString(undefined, {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : Math.round(display).toLocaleString();

  return (
    <span className="font-mono-tabular">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

export function StatusBadge({ status }: { status: StockStatus | string }) {
  const map: Record<string, string> = {
    Critical:
      'bg-[#FF4D6D]/15 text-[#FF4D6D] border-[#FF4D6D]/50 shadow-[0_0_12px_-3px_rgba(255,77,109,0.55)]',
    Immediate:
      'bg-[#FF4D6D]/15 text-[#FF4D6D] border-[#FF4D6D]/50 shadow-[0_0_12px_-3px_rgba(255,77,109,0.55)]',
    Expired:
      'bg-[#FF4D6D]/15 text-[#FF4D6D] border-[#FF4D6D]/50 shadow-[0_0_12px_-3px_rgba(255,77,109,0.55)]',
    Rejected:
      'bg-[#FF4D6D]/15 text-[#FF4D6D] border-[#FF4D6D]/50 shadow-[0_0_12px_-3px_rgba(255,77,109,0.55)]',
    Warning:
      'bg-[#FFD700]/14 text-[#FFD700] border-[#FFD700]/45 shadow-[0_0_12px_-3px_rgba(255,215,0,0.45)]',
    High:
      'bg-[#FFD700]/14 text-[#FFD700] border-[#FFD700]/45 shadow-[0_0_12px_-3px_rgba(255,215,0,0.45)]',
    Upcoming:
      'bg-[#FFD700]/14 text-[#FFD700] border-[#FFD700]/45 shadow-[0_0_12px_-3px_rgba(255,215,0,0.45)]',
    Pending:
      'bg-[#FFD700]/14 text-[#FFD700] border-[#FFD700]/45 shadow-[0_0_12px_-3px_rgba(255,215,0,0.45)]',
    'Within 30 Days':
      'bg-[#FF4D6D]/15 text-[#FF4D6D] border-[#FF4D6D]/50 shadow-[0_0_12px_-3px_rgba(255,77,109,0.45)]',
    'Within 60 Days':
      'bg-[#FFD700]/14 text-[#FFD700] border-[#FFD700]/45 shadow-[0_0_12px_-3px_rgba(255,215,0,0.4)]',
    'Within 90 Days':
      'bg-[#00D9A6]/14 text-[#00D9A6] border-[#00D9A6]/40 shadow-[0_0_10px_-3px_rgba(0,217,166,0.35)]',
    Normal:
      'bg-[#00D9A6]/14 text-[#00D9A6] border-[#00D9A6]/45 shadow-[0_0_12px_-3px_rgba(0,217,166,0.4)]',
    Routine:
      'bg-[#00D9A6]/14 text-[#00D9A6] border-[#00D9A6]/45 shadow-[0_0_12px_-3px_rgba(0,217,166,0.4)]',
    Moderate:
      'bg-[#00D9A6]/14 text-[#00D9A6] border-[#00D9A6]/45 shadow-[0_0_12px_-3px_rgba(0,217,166,0.4)]',
    'In Transit':
      'bg-[#00D9A6]/14 text-[#00D9A6] border-[#00D9A6]/45 shadow-[0_0_12px_-3px_rgba(0,217,166,0.4)]',
    Surplus:
      'bg-[#00FF9C]/15 text-[#00FF9C] border-[#00FF9C]/50 shadow-[0_0_14px_-3px_rgba(0,255,156,0.5)]',
    Approved:
      'bg-[#00FF9C]/15 text-[#00FF9C] border-[#00FF9C]/50 shadow-[0_0_14px_-3px_rgba(0,255,156,0.5)]',
    Completed:
      'bg-[#39FF88]/15 text-[#39FF88] border-[#39FF88]/50 shadow-[0_0_14px_-3px_rgba(57,255,136,0.5)]',
    Delivered:
      'bg-[#39FF88]/15 text-[#39FF88] border-[#39FF88]/50 shadow-[0_0_14px_-3px_rgba(57,255,136,0.5)]',
    Sufficient:
      'bg-[#00FF9C]/14 text-[#00FF9C] border-[#00FF9C]/45',
    'Safe (>90 Days)':
      'bg-[#00FF9C]/14 text-[#00FF9C] border-[#00FF9C]/40',
  };

  const cls =
    map[status] ??
    'bg-[#0D241D] text-[#91ADA0] border-[#00D9A6]/30';

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border whitespace-nowrap shrink-0 ${cls}`}
    >
      {status}
    </span>
  );
}

export function CircularGauge({
  percent,
  label,
  color = '#00FF9C',
  size = 64,
}: {
  percent: number;
  label: string;
  color?: string;
  size?: number;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="rgba(145, 173, 160, 0.16)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            filter: `drop-shadow(0 0 6px ${color})`,
            transition: 'stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xs font-bold font-mono-tabular text-[#F2FFF8]">{label}</span>
      </div>
    </div>
  );
}

export function NeonLoadingScreen({ message = 'Synchronizing Supply Intelligence' }: { message?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050D0B]/95 backdrop-blur-md">
      <div className="relative w-24 h-24 flex items-center justify-center mb-6">
        <div
          className="absolute inset-0 rounded-full border-2 border-[#00FF9C]/25 border-t-[#00FF9C] animate-spin"
          style={{ boxShadow: '0 0 28px rgba(0, 255, 156, 0.35)' }}
        />
        <div
          className="absolute inset-3 rounded-full border-2 border-[#00D9A6]/20 border-b-[#FFD700] animate-spin"
          style={{ animationDirection: 'reverse', animationDuration: '1.6s' }}
        />
        <span className="font-display font-extrabold text-lg text-[#00FF9C] neon-glow-text-emerald">
          MS
        </span>
      </div>
      <h2 className="font-display text-xl font-bold text-[#F2FFF8] tracking-tight mb-2">
        MediStock AI
      </h2>
      <p className="text-sm text-[#91ADA0] mb-5">{message}</p>
      <div className="w-64 h-1.5 rounded-full bg-[#0D241D] border border-[#00FF9C]/20 overflow-hidden">
        <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#00D9A6] via-[#00FF9C] to-[#FFD700] neon-shimmer-bar" />
      </div>
    </div>
  );
}
