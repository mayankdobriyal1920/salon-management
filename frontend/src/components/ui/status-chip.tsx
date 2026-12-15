import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type StatusTone =
  | "success"
  | "warning"
  | "error"
  | "info"
  | "primary"
  | "neutral";

const toneStyles: Record<StatusTone, string> = {
  // Text uses AA-safe variants; the raw semantic color is reserved for dots/icons.
  success: "bg-success-soft text-success-text",
  warning: "bg-warning-soft text-warning-text",
  error: "bg-error-soft text-error-text",
  info: "bg-info-soft text-info-text",
  primary: "bg-primary-soft text-primary",
  neutral: "bg-background text-secondary",
};

/**
 * Status is always conveyed by icon + text + color (never color alone),
 * per spec §2. The icon prop is required to enforce this.
 */
export function StatusChip({
  tone,
  icon: Icon,
  children,
  className = "",
}: {
  tone: StatusTone;
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-pill px-2.5 py-1 text-xs font-semibold ${toneStyles[tone]} ${className}`}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      {children}
    </span>
  );
}
