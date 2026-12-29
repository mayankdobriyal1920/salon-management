import type { CSSProperties } from "react";
import "@/styles/skeleton.css";

export type SkeletonVariant =
  | "dashboard"
  | "table"
  | "cards"
  | "list"
  | "page"
  | "plans"
  | "form"
  | "inline";

type SkeletonProps = {
  width?: string | number;
  height?: string | number;
  circle?: boolean;
  className?: string;
  style?: CSSProperties;
};

/** Single animated placeholder block. */
export function Skeleton({
  width,
  height,
  circle = false,
  className = "",
  style,
}: SkeletonProps) {
  return (
    <span
      aria-hidden="true"
      className={`sk-block${circle ? " sk-circle" : ""}${className ? ` ${className}` : ""}`}
      style={{ width, height, ...style }}
    />
  );
}

function Lines({ count = 3, widths }: { count?: number; widths?: string[] }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} width={widths?.[i] ?? (i % 2 === 0 ? "100%" : "78%")} height="12px" />
      ))}
    </>
  );
}

function HeaderBlock() {
  return (
    <div className="sk-header">
      <div className="sk-header-text">
        <Skeleton width="220px" height="24px" />
        <Skeleton width="320px" height="12px" />
      </div>
      <div className="sk-header-actions">
        <Skeleton width="110px" height="36px" />
        <Skeleton width="96px" height="36px" />
      </div>
    </div>
  );
}

function StatCards({ count = 4 }: { count?: number }) {
  return (
    <div className="sk-stat-grid">
      {Array.from({ length: count }, (_, i) => (
        <div className="sk-card" key={i}>
          <Skeleton width="45%" height="12px" />
          <Skeleton width="60%" height="28px" />
          <Skeleton width="35%" height="10px" />
        </div>
      ))}
    </div>
  );
}

function TableRows({ rows = 6, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="sk-table" role="presentation">
      <div className="sk-table-head">
        {Array.from({ length: columns }, (_, i) => (
          <Skeleton key={i} width={i === 0 ? "70%" : "55%"} height="11px" />
        ))}
      </div>
      {Array.from({ length: rows }, (_, r) => (
        <div className="sk-table-row" key={r}>
          {Array.from({ length: columns }, (_, c) => (
            <Skeleton key={c} width={c === 0 ? "85%" : c === columns - 1 ? "45%" : "65%"} height="12px" />
          ))}
        </div>
      ))}
    </div>
  );
}

function Cards({ count = 3 }: { count?: number }) {
  return (
    <div className="sk-card-grid">
      {Array.from({ length: count }, (_, i) => (
        <div className="sk-card sk-card-tall" key={i}>
          <Skeleton width="50%" height="18px" />
          <Lines count={3} />
          <Skeleton width="100%" height="34px" />
        </div>
      ))}
    </div>
  );
}

export type SkeletonLoaderProps = {
  variant?: SkeletonVariant;
  rows?: number;
  cards?: number;
  label?: string;
  className?: string;
};

/**
 * Common skeleton loader used in place of plain "Loading…" text across all
 * pages. Announces itself to screen readers while showing layout-matched
 * animated placeholders.
 */
export function SkeletonLoader({
  variant = "page",
  rows = 6,
  cards = 3,
  label = "Loading content",
  className = "",
}: SkeletonLoaderProps) {
  let body: React.ReactNode;
  switch (variant) {
    case "dashboard":
      body = (
        <>
          <HeaderBlock />
          <StatCards count={4} />
          <div className="sk-panel-grid">
            <div className="sk-card sk-panel"><Skeleton width="35%" height="16px" /><Skeleton height="160px" /></div>
            <div className="sk-card sk-panel"><Skeleton width="35%" height="16px" /><Skeleton height="160px" /></div>
          </div>
          <TableRows rows={Math.min(rows, 5)} columns={5} />
        </>
      );
      break;
    case "table":
      body = <><HeaderBlock /><TableRows rows={rows} /></>;
      break;
    case "cards":
      body = <><HeaderBlock /><Cards count={cards} /></>;
      break;
    case "plans":
      body = <><HeaderBlock /><Cards count={3} /></>;
      break;
    case "list":
      body = (
        <div className="sk-list">
          {Array.from({ length: rows }, (_, i) => (
            <div className="sk-list-row" key={i}>
              <Skeleton circle width="36px" height="36px" />
              <div className="sk-list-text"><Lines count={2} widths={["65%", "40%"]} /></div>
              <Skeleton width="70px" height="28px" />
            </div>
          ))}
        </div>
      );
      break;
    case "form":
      body = (
        <div className="sk-card sk-form">
          <Skeleton width="30%" height="18px" />
          {Array.from({ length: Math.max(rows, 4) }, (_, i) => (
            <div className="sk-field" key={i}>
              <Skeleton width="25%" height="11px" />
              <Skeleton height="38px" />
            </div>
          ))}
          <Skeleton width="120px" height="38px" />
        </div>
      );
      break;
    case "inline":
      body = (
        <div className="sk-inline">
          <Skeleton circle width="18px" height="18px" />
          <Skeleton width="140px" height="12px" />
        </div>
      );
      break;
    default:
      body = (
        <>
          <HeaderBlock />
          <div className="sk-card sk-page-body">
            <Lines count={4} />
            <TableRows rows={Math.min(rows, 4)} columns={4} />
          </div>
        </>
      );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={`sk-root ${className}`.trim()}
    >
      <span className="sr-only">{label}…</span>
      {body}
    </div>
  );
}

export default SkeletonLoader;
