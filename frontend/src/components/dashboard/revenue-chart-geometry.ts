export interface RevenuePoint {
  date: string;
  revenue: number;
  bills: number;
}

export interface ChartPoint {
  x: number;
  y: number;
  label: string;
  value: number;
  bills: number;
}

export interface RevenueChartGeometry {
  width: number;
  height: number;
  compact: boolean;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
  plotWidth: number;
  plotHeight: number;
  baseline: number;
  total: number;
  yMax: number;
  points: ChartPoint[];
  linePath: string;
  areaPath: string;
  showAllMarkers: boolean;
  shownLabels: Set<number>;
  gridLevels: Array<{ y: number; label: string }>;
}

export function compactMoney(value: number): string {
  const n = Number(value || 0);
  if (n >= 100000) return `₹${(n / 100000).toFixed(n >= 1000000 ? 0 : 1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k`;
  return `₹${Math.round(n)}`;
}

/** Backend DATE columns can serialize as full ISO timestamps, not YYYY-MM-DD. */
export function shortDate(date: string): string {
  const iso = String(date || "").slice(0, 10);
  return iso.length >= 10 ? iso.slice(5) : iso;
}

/** Round the y-axis ceiling up to a readable "nice" number >= max value. */
export function niceCeiling(value: number): number {
  if (value <= 0) return 100;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const scaled = value / magnitude;
  const factor = scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 2.5 ? 2.5 : scaled <= 5 ? 5 : 10;
  return factor * magnitude;
}

/** Pick non-overlapping x-axis label indices, prioritizing first and last. */
export function thinnedLabelIndices(
  points: Array<{ x: number }>,
  compact: boolean,
  plotWidth: number,
): Set<number> {
  const minLabelGap = compact ? 46 : 62;
  const step = Math.max(
    1,
    Math.ceil(points.length / Math.max(1, Math.floor(plotWidth / minLabelGap))),
  );
  const shown = new Set<number>();
  let lastX = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const x = points[i].x;
    const isEdge = i === 0 || i === points.length - 1;
    if (x - lastX >= minLabelGap && (isEdge || i % step === 0)) {
      shown.add(i);
      lastX = x;
    }
  }
  if (points.length > 1 && !shown.has(points.length - 1)) {
    const lastIdx = points.length - 1;
    const prevIdx = Math.max(...shown);
    if (points[lastIdx].x - points[prevIdx].x >= minLabelGap * 0.8) {
      shown.delete(prevIdx);
      shown.add(lastIdx);
    }
  }
  return shown;
}

/** Compute SVG geometry in real CSS pixels for any container width. */
export function buildRevenueChartGeometry(
  series: RevenuePoint[],
  containerWidth: number,
): RevenueChartGeometry {
  const width = Math.max(Math.floor(containerWidth), 240);
  const compact = width < 420;
  const height = compact ? 156 : 188;
  const padLeft = compact ? 46 : 52;
  const padRight = compact ? 10 : 14;
  const padTop = 14;
  const padBottom = 26;
  const plotWidth = Math.max(width - padLeft - padRight, 1);
  const plotHeight = height - padTop - padBottom;
  const baseline = padTop + plotHeight;

  const values = series.map((point) => Number(point.revenue) || 0);
  const total = values.reduce((sum, value) => sum + value, 0);
  const yMax = niceCeiling(Math.max(...values));

  const points: ChartPoint[] = series.map((point, index) => ({
    x: series.length === 1
      ? padLeft + plotWidth / 2
      : padLeft + (index / (series.length - 1)) * plotWidth,
    y: baseline - (values[index] / yMax) * plotHeight,
    label: shortDate(point.date),
    value: values[index],
    bills: Number(point.bills) || 0,
  }));

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath = points.length > 1
    ? `${linePath} L${points[points.length - 1].x.toFixed(1)} ${baseline} L${points[0].x.toFixed(1)} ${baseline} Z`
    : "";

  const markerGap = points.length > 1 ? plotWidth / (points.length - 1) : plotWidth;
  const showAllMarkers = points.length <= 10 && markerGap >= 24;

  // Thin out date labels based on available width so labels never collide.
  const shownLabels = thinnedLabelIndices(points, compact, plotWidth);

  const gridLevels = [0, 0.5, 1].map((ratio) => ({
    y: baseline - ratio * plotHeight,
    label: compactMoney(yMax * ratio),
  }));

  return {
    width, height, compact,
    padLeft, padRight, padTop, padBottom,
    plotWidth, plotHeight, baseline,
    total, yMax, points, linePath, areaPath,
    showAllMarkers, shownLabels, gridLevels,
  };
}
