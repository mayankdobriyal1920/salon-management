import { formatINRFromPaise } from "@/lib/format";

export function Money({
  paise,
  wholeRupees = false,
  className = "",
}: {
  /** Integer paise, never a binary float. */
  paise: number;
  wholeRupees?: boolean;
  className?: string;
}) {
  return (
    <span className={`tabular-nums ${className}`}>
      {formatINRFromPaise(paise, { wholeRupees })}
    </span>
  );
}
