"use client";

import { useEffect, useRef, useState } from "react";
import {
  compactMoney,
  niceCeiling,
  shortDate,
  thinnedLabelIndices,
} from "@/components/dashboard/revenue-chart-geometry";
import "../../styles/reports.css";

export interface DailyReportPoint {
  date: string;
  revenue: number;
  expenses: number;
}

interface RevenueVsExpensesChartProps {
  daily: DailyReportPoint[];
  showExpenses?: boolean;
}

interface Bucket {
  label: string;
  revenue: number;
  expenses: number;
}

const FALLBACK_WIDTH = 560;
const MAX_BUCKETS = 14;

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Group daily rows into at most 14 readable buckets. */
function bucketize(daily: DailyReportPoint[]): Bucket[] {
  const size = Math.max(1, Math.ceil(daily.length / MAX_BUCKETS));
  const buckets: Bucket[] = [];
  for (let i = 0; i < daily.length; i += size) {
    const slice = daily.slice(i, i + size);
    buckets.push({
      label: shortDate(slice[0].date),
      revenue: slice.reduce((sum, d) => sum + (Number(d.revenue) || 0), 0),
      expenses: slice.reduce((sum, d) => sum + (Number(d.expenses) || 0), 0),
    });
  }
  return buckets;
}

/** Responsive grouped bar chart for Revenue vs Expenses.
 *  Geometry is computed in real CSS pixels so bars, labels and axes stay
 *  crisp at every container width — no horizontal scrolling or rotated labels. */
export function RevenueVsExpensesChart({ daily, showExpenses = true }: RevenueVsExpensesChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    const node = wrapRef.current;
    if (!node) return;

    const measure = () => {
      const next = Math.floor(node.getBoundingClientRect().width);
      if (next > 0) setWidth((prev) => (prev === next ? prev : next));
    };

    measure();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const buckets = bucketize(daily);
  if (!buckets.length) {
    return <p className="rp-empty">No revenue or expenses in this period.</p>;
  }

  const w = Math.max(width, 240);
  const compact = w < 420;
  const height = compact ? 164 : 196;
  const padLeft = compact ? 42 : 48;
  const padRight = 10;
  const padTop = 14;
  const padBottom = 26;
  const plotWidth = Math.max(w - padLeft - padRight, 1);
  const plotHeight = height - padTop - padBottom;
  const baseline = padTop + plotHeight;

  const yMax = niceCeiling(Math.max(...buckets.flatMap((b) =>
    showExpenses ? [b.revenue, b.expenses] : [b.revenue],
  )));
  const slotWidth = plotWidth / buckets.length;
  const barGap = Math.min(4, Math.max(1, slotWidth * 0.08));
  const barWidth = showExpenses
    ? Math.min(22, Math.max(2, (slotWidth - barGap * 3) / 2))
    : Math.min(28, Math.max(3, slotWidth - barGap * 2));

  const centers = buckets.map((_, i) => padLeft + (i + 0.5) * slotWidth);
  const shownLabels = thinnedLabelIndices(centers.map((x) => ({ x })), compact, plotWidth);
  const gridLevels = [0, 0.5, 1].map((ratio) => ({
    y: baseline - ratio * plotHeight,
    label: compactMoney(yMax * ratio),
  }));
  const active = activeIndex !== null && activeIndex < buckets.length ? buckets[activeIndex] : null;
  const activeCenter = activeIndex !== null ? centers[activeIndex] : 0;

  function handlePointerMove(event: React.MouseEvent<SVGRectElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const bounds = svg.getBoundingClientRect();
    const scale = bounds.width > 0 ? w / bounds.width : 1;
    const localX = (event.clientX - bounds.left) * scale;
    const index = Math.floor((localX - padLeft) / slotWidth);
    setActiveIndex(Math.min(Math.max(index, 0), buckets.length - 1));
  }

  function handleKeyDown(event: React.KeyboardEvent<SVGSVGElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((current) => {
        const start = current ?? (event.key === "ArrowRight" ? -1 : buckets.length);
        const next = start + (event.key === "ArrowRight" ? 1 : -1);
        return Math.min(Math.max(next, 0), buckets.length - 1);
      });
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  }

  return (
    <div className="rp-trend-chart" ref={wrapRef}>
      <div className="rp-legend">
        <span><i className="rev" />Revenue</span>
        {showExpenses && <span><i className="exp" />Expenses</span>}
      </div>
      <svg
        ref={svgRef}
        className="rp-trend-svg"
        viewBox={`0 0 ${w} ${height}`}
        width={w}
        height={height}
        role="img"
        tabIndex={0}
        aria-label={`${showExpenses ? "Revenue vs expenses" : "Daily sales revenue"} chart with ${buckets.length} periods. Use left and right arrow keys to inspect each period.`}
        onKeyDown={handleKeyDown}
        onFocus={() => setActiveIndex((current) => current ?? buckets.length - 1)}
        onBlur={() => setActiveIndex(null)}
      >
        {gridLevels.map((level) => (
          <g key={level.label}>
            <line
              x1={padLeft}
              x2={padLeft + plotWidth}
              y1={level.y}
              y2={level.y}
              stroke="var(--border-soft, #eeeaf7)"
              strokeWidth="1"
              strokeDasharray={level.y === baseline ? undefined : "3 3"}
            />
            <text
              x={padLeft - 8}
              y={level.y + 4}
              textAnchor="end"
              fontSize={compact ? 10 : 11}
              fill="var(--text-muted, #667085)"
            >
              {level.label}
            </text>
          </g>
        ))}

        {activeIndex !== null && (
          <rect
            x={padLeft + activeIndex * slotWidth}
            y={padTop}
            width={slotWidth}
            height={plotHeight}
            fill="var(--primary-soft, #eee8fc)"
            fillOpacity=".55"
          />
        )}

        {buckets.map((bucket, index) => {
          const center = centers[index];
          const revH = (bucket.revenue / yMax) * plotHeight;
          const expH = (bucket.expenses / yMax) * plotHeight;
          return (
            <g key={`${bucket.label}-${index}`}>
              <rect
                x={showExpenses ? center - barWidth - barGap / 2 : center - barWidth / 2}
                y={baseline - revH}
                width={barWidth}
                height={revH > 0 ? Math.max(revH, 2) : 0}
                rx="2"
                fill="var(--primary-strong, #7331b6)"
              />
              {showExpenses && (
                <rect
                  x={center + barGap / 2}
                  y={baseline - expH}
                  width={barWidth}
                  height={expH > 0 ? Math.max(expH, 2) : 0}
                  rx="2"
                  fill="var(--error-text, #b91c1c)"
                  fillOpacity=".8"
                />
              )}
            </g>
          );
        })}

        {buckets.map((bucket, index) => (
          shownLabels.has(index) ? (
            <text
              key={`label-${index}`}
              x={centers[index]}
              y={height - 6}
              textAnchor={index === 0 ? "start" : index === buckets.length - 1 ? "end" : "middle"}
              fontSize={compact ? 10 : 11}
              fill="var(--text-muted, #667085)"
            >
              {bucket.label}
            </text>
          ) : null
        ))}

        <rect
          x={padLeft}
          y={padTop}
          width={plotWidth}
          height={plotHeight}
          fill="transparent"
          onMouseMove={handlePointerMove}
          onMouseLeave={() => setActiveIndex(null)}
        />
      </svg>

      {active && (
        <div
          className="rp-trend-tooltip"
          style={{
            left: `${Math.min(Math.max(activeCenter, 78), Math.max(w - 78, 78))}px`,
          }}
        >
          <strong>{active.label}</strong>
          <span><i className="rev" />Revenue {money(active.revenue)}</span>
          {showExpenses && <span><i className="exp" />Expenses {money(active.expenses)}</span>}
        </div>
      )}
    </div>
  );
}
