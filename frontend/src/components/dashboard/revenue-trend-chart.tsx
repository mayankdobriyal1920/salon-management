"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  buildRevenueChartGeometry,
  type RevenuePoint,
} from "./revenue-chart-geometry";
import "../../styles/dashboard.css";

interface RevenueTrendChartProps {
  series: RevenuePoint[];
  range: number;
}

const FALLBACK_WIDTH = 520;

function money(value: number): string {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

/** Responsive SVG revenue chart — geometry is computed in real CSS pixels so
 *  labels, dots and strokes never stretch or shrink with the viewport. */
export function RevenueTrendChart({ series, range }: RevenueTrendChartProps) {
  const gradientId = useId();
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

  if (!series.length) {
    return (
      <p className="dashboard-link dashboard-chart-empty">
        No bills in the last {range} days yet.
      </p>
    );
  }

  const chart = buildRevenueChartGeometry(series, width);
  const {
    height, padLeft, padTop, plotWidth, plotHeight, baseline,
    points, linePath, areaPath, showAllMarkers, shownLabels, gridLevels,
  } = chart;
  const active = activeIndex !== null && activeIndex < points.length ? points[activeIndex] : null;

  function handlePointerMove(event: React.MouseEvent<SVGRectElement>) {
    const svg = svgRef.current;
    if (!svg || points.length < 2) {
      setActiveIndex(0);
      return;
    }
    const bounds = svg.getBoundingClientRect();
    const scale = bounds.width > 0 ? width / bounds.width : 1;
    const localX = (event.clientX - bounds.left) * scale;
    const ratio = (localX - padLeft) / plotWidth;
    const index = Math.round(Math.min(Math.max(ratio, 0), 1) * (points.length - 1));
    setActiveIndex(index);
  }

  function handleKeyDown(event: React.KeyboardEvent<SVGSVGElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      setActiveIndex((current) => {
        const start = current ?? (event.key === "ArrowRight" ? -1 : points.length);
        const next = start + (event.key === "ArrowRight" ? 1 : -1);
        return Math.min(Math.max(next, 0), points.length - 1);
      });
    } else if (event.key === "Escape") {
      setActiveIndex(null);
    }
  }

  return (
    <div className="dashboard-revenue-chart" ref={wrapRef}>
      <svg
        ref={svgRef}
        className="dashboard-revenue-svg"
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        tabIndex={0}
        aria-label={`Revenue trend for the last ${series.length} days, total ${money(chart.total)}. Use left and right arrow keys to inspect each day.`}
        onKeyDown={handleKeyDown}
        onFocus={() => setActiveIndex((current) => current ?? points.length - 1)}
        onBlur={() => setActiveIndex(null)}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a22ef5" stopOpacity=".32" />
            <stop offset="100%" stopColor="#a22ef5" stopOpacity="0" />
          </linearGradient>
        </defs>

        {gridLevels.map((level) => (
          <g key={level.label}>
            <line
              x1={padLeft}
              x2={padLeft + plotWidth}
              y1={level.y}
              y2={level.y}
              stroke="#e8e2f3"
              strokeWidth="1"
              strokeDasharray={level.y === baseline ? undefined : "3 3"}
            />
            <text
              x={padLeft - 8}
              y={level.y + 4}
              textAnchor="end"
              fontSize={chart.compact ? 10 : 11}
              fill="#6b637f"
            >
              {level.label}
            </text>
          </g>
        ))}

        {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
        <path
          d={linePath}
          fill="none"
          stroke="#8800df"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((point, index) => {
          const isActive = activeIndex === index;
          if (!showAllMarkers && !isActive) return null;
          return (
            <circle
              key={`${point.label}-${index}`}
              cx={point.x}
              cy={point.y}
              r={isActive ? 5 : 3.5}
              fill="#fff"
              stroke="#8800df"
              strokeWidth="2"
            />
          );
        })}

        {active && (
          <line
            x1={active.x}
            x2={active.x}
            y1={padTop}
            y2={baseline}
            stroke="#8800df"
            strokeOpacity=".35"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
        )}

        {points.map((point, index) => (
          shownLabels.has(index) ? (
            <text
              key={`label-${index}`}
              x={point.x}
              y={height - 6}
              textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
              fontSize={chart.compact ? 10 : 11}
              fill="#5c5470"
            >
              {point.label}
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
          className="dashboard-revenue-tooltip"
          style={{
            left: `${Math.min(Math.max(active.x, 72), Math.max(width - 72, 72))}px`,
            top: `${Math.max(active.y - 12, 8)}px`,
          }}
        >
          <strong>{money(active.value)}</strong>
          <span>{active.label} · {active.bills} bill{active.bills === 1 ? "" : "s"}</span>
        </div>
      )}
      <p className="sr-only">
        Total revenue over the last {range} days: {money(chart.total)}.
      </p>
    </div>
  );
}
