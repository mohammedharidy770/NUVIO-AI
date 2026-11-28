import React, { useId, useState } from 'react';
import { motion } from 'motion/react';
import { NUVIO_EASE } from './MotionPrimitives';

export interface BarDatum {
  label: string;
  value: number;
  hint?: string;
}

export function SimpleBarChart({
  data,
  unit = '',
  colorClass = 'bg-gradient-to-t from-[#b91c1c] to-[#ef4444]',
  emptyText,
}: {
  data: BarDatum[];
  unit?: string;
  colorClass?: string;
  emptyText: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxVal = Math.max(...data.map((d) => d.value), 0);

  if (data.length === 0 || maxVal === 0) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-[#6b7280] dark:text-[#737373] border border-dashed border-[#e5e7eb] dark:border-[#262626] rounded-[12px] bg-[#fafafa] dark:bg-[#1a1a1a]/40">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="relative h-48 flex flex-col justify-end pt-5">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-5 bottom-6 flex flex-col justify-between">
        <div className="border-t border-[#e5e7eb] dark:border-[#262626]" />
        <div className="border-t border-[#e5e7eb] dark:border-[#262626]" />
        <div className="border-t border-[#e5e7eb] dark:border-[#262626]" />
      </div>

      <div className="relative z-10 h-40 flex items-end justify-between gap-2">
        {data.map((item, idx) => {
          const pct = Math.max(5, Math.round((item.value / maxVal) * 100));
          const isHovered = hoveredIdx === idx;
          return (
            <div
              key={`${item.label}_${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group min-w-0"
            >
              <span
                className={`text-[11px] font-mono-tabular transition-colors truncate ${
                  isHovered
                    ? 'text-[#dc2626] dark:text-[#ef4444] font-semibold'
                    : 'text-[#6b7280] dark:text-[#a3a3a3] opacity-85'
                }`}
              >
                {item.value > 0 ? `${item.value}${unit}` : '0'}
              </span>
              <div className="w-full max-w-[34px] flex-1 flex items-end bg-[#f3f4f6] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626] rounded-md overflow-hidden p-0.5">
                <motion.div
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: item.value > 0 ? 1 : 0 }}
                  transition={{ duration: 0.42, delay: idx * 0.03, ease: NUVIO_EASE }}
                  style={{ height: item.value > 0 ? `${pct}%` : '0%', transformOrigin: 'bottom' }}
                  className={`w-full rounded-sm transition-opacity ${
                    item.value > 0 ? colorClass : 'bg-transparent'
                  } ${isHovered ? 'opacity-100 shadow-[0_0_12px_rgba(239,68,68,0.35)]' : 'opacity-90'}`}
                  title={item.hint || `${item.label}: ${item.value}${unit}`}
                />
              </div>
              <span className="text-[11px] text-[#6b7280] dark:text-[#737373] truncate max-w-full">
                {item.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TrendLineChart({
  data,
  unit = '',
  strokeColor = '#ef4444',
  emptyText,
}: {
  data: BarDatum[];
  unit?: string;
  strokeColor?: string;
  emptyText: string;
}) {
  const gradId = useId().replace(/:/g, '');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const hasAny = data.some((d) => d.value > 0);

  if (data.length < 2 || !hasAny) {
    return (
      <div className="h-44 flex items-center justify-center text-xs text-[#6b7280] dark:text-[#737373] border border-dashed border-[#e5e7eb] dark:border-[#262626] rounded-[12px] bg-[#fafafa] dark:bg-[#1a1a1a]/40">
        {emptyText}
      </div>
    );
  }

  const width = 460;
  const height = 152;
  const padX = 18;
  const padTop = 20;
  const padBottom = 16;
  const maxVal = Math.max(...data.map((d) => d.value), 1);

  const points = data.map((d, idx) => {
    const x = padX + (idx / (data.length - 1)) * (width - padX * 2);
    const y = height - padBottom - (d.value / maxVal) * (height - padTop - padBottom);
    return { x, y, ...d };
  });

  let linePath = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    linePath += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${height - padBottom} L ${points[0].x} ${height - padBottom} Z`;
  const hovered = hoveredIdx !== null ? points[hoveredIdx] : null;

  return (
    <div className="space-y-2 relative">
      <div className="flex items-center justify-between text-[11px] h-4">
        <span className="text-[#6b7280] dark:text-[#737373]">
          {hovered ? `${hovered.label}:` : ''}
        </span>
        <span className="font-mono-tabular font-semibold" style={{ color: strokeColor }}>
          {hovered ? `${hovered.value}${unit}` : ''}
        </span>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-36 overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
            <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0.25, 0.5, 0.75, 1].map((step) => {
          const y = height - padBottom - step * (height - padTop - padBottom);
          return (
            <line
              key={step}
              x1={padX}
              y1={y}
              x2={width - padX}
              y2={y}
              stroke="currentColor"
              strokeDasharray="3 4"
              className="text-[#e5e7eb] dark:text-[#262626]"
            />
          );
        })}
        <line
          x1={padX}
          y1={height - padBottom}
          x2={width - padX}
          y2={height - padBottom}
          stroke="currentColor"
          className="text-[#e5e7eb] dark:text-[#262626]"
        />

        <motion.path
          d={areaPath}
          fill={`url(#${gradId})`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45, ease: NUVIO_EASE }}
        />

        <motion.path
          d={linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.5"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, ease: NUVIO_EASE }}
        />

        {points.map((p, idx) => {
          const active = hoveredIdx === idx;
          return (
            <g
              key={idx}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              {active && (
                <line
                  x1={p.x}
                  y1={padTop}
                  x2={p.x}
                  y2={height - padBottom}
                  stroke={strokeColor}
                  strokeOpacity="0.35"
                  strokeWidth="1"
                />
              )}
              <circle cx={p.x} cy={p.y} r={active ? 6 : 3.5} fill={strokeColor} fillOpacity={active ? 0.25 : 0} />
              <circle cx={p.x} cy={p.y} r={active ? 4 : 3} fill={strokeColor} />
              <title>{`${p.label}: ${p.value}${unit}`}</title>
            </g>
          );
        })}
      </svg>

      <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[#6b7280] dark:text-[#737373] px-1">
        <span>{data[0]?.label}</span>
        <span>{data[Math.floor(data.length / 2)]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  );
}

export function ActivityHeatmap({
  cells,
  emptyText,
}: {
  cells: Array<{ date: string; count: number }>;
  emptyText: string;
}) {
  const hasAny = cells.some((c) => c.count > 0);
  if (!hasAny) {
    return (
      <div className="h-28 flex items-center justify-center text-xs text-[#6b7280] dark:text-[#737373] border border-dashed border-[#e5e7eb] dark:border-[#262626] rounded-[12px] bg-[#fafafa] dark:bg-[#1a1a1a]/40">
        {emptyText}
      </div>
    );
  }

  const max = Math.max(...cells.map((c) => c.count), 1);

  return (
    <div className="grid grid-cols-10 sm:grid-cols-15 gap-1.5">
      {cells.map((c) => {
        const ratio = c.count / max;
        const tone =
          c.count === 0
            ? 'bg-[#f3f4f6] dark:bg-[#1a1a1a] border border-[#e5e7eb] dark:border-[#262626]'
            : ratio < 0.25
              ? 'bg-[#dc2626]/20 border border-[#dc2626]/25'
              : ratio < 0.5
                ? 'bg-[#dc2626]/40 border border-[#dc2626]/35'
                : ratio < 0.75
                  ? 'bg-[#dc2626]/65 border border-[#ef4444]/45'
                  : 'bg-[#ef4444] border border-[#f87171]/60 shadow-[0_0_8px_rgba(239,68,68,0.3)]';
        return (
          <div
            key={c.date}
            className={`aspect-square rounded-[4px] ${tone} transition-transform hover:scale-110`}
            title={`${c.date}: ${c.count}`}
          />
        );
      })}
    </div>
  );
}
