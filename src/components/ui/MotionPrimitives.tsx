import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';

export const NUVIO_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export function PageTransition({
  children,
  sectionKey,
}: {
  children: React.ReactNode;
  sectionKey: string;
}) {
  return (
    <motion.div
      key={sectionKey}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: NUVIO_EASE }}
    >
      {children}
    </motion.div>
  );
}

export function AnimatedNumber({ value }: { value: number }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const start = display;
    const diff = value - start;
    if (diff === 0) return;

    const duration = 320;
    const startTime = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(start + diff * eased));
      if (t < 1) {
        raf = requestAnimationFrame(step);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <span className="font-mono-tabular">{display}</span>;
}

export function ProgressRing({
  percentage,
  size = 96,
  strokeWidth = 7,
  accent = 'crimson',
  children,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  accent?: 'crimson' | 'green' | 'sky' | 'violet' | 'amber' | 'blue' | 'cyan' | 'ai';
  children?: React.ReactNode;
}) {
  const clamped = Math.min(100, Math.max(0, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    accent === 'green'
      ? '#10b981'
      : accent === 'sky' || accent === 'cyan'
        ? '#0ea5e9'
        : accent === 'violet'
          ? '#8b5cf6'
          : accent === 'amber'
            ? '#f59e0b'
            : accent === 'blue'
              ? '#3b82f6'
              : '#ef4444';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-[#e5e7eb] dark:text-[#1a1a1a]"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {children}
        </div>
      )}
    </div>
  );
}
