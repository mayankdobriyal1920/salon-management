// Money is stored as integer paise (spec §7). Formatting converts only for
// display; authoritative calculations must stay in paise/fixed precision.
const inrFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const inrWholeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Format an integer-paise amount with Indian grouping (₹1,23,456.78). */
export function formatINRFromPaise(
  paise: number,
  options: { wholeRupees?: boolean } = {},
): string {
  const amount = paise / 100;
  return options.wholeRupees
    ? inrWholeFormatter.format(amount)
    : inrFormatter.format(amount);
}

/** Format a rupee amount that has already been calculated elsewhere. */
export function formatINR(
  rupees: number,
  options: { wholeRupees?: boolean } = {},
): string {
  return options.wholeRupees
    ? inrWholeFormatter.format(rupees)
    : inrFormatter.format(rupees);
}
