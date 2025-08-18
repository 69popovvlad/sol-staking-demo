// -------------------------------------------------------------
// Safe helpers for bigint-encoded token amounts.
// Now tolerate already-shifted floats (e.g. 1249.75) without crashing.
// -------------------------------------------------------------

/** Convert arbitrary input to BigInt if it's an *integer*. */
export const toBig = (val: string | number | bigint): bigint => {
  if (typeof val === "bigint") return val;

  if (typeof val === "number") {
    if (!Number.isInteger(val))
      throw new Error("toBig: value is fractional number");
    return BigInt(val);
  }

  // string
  if (val.includes(".")) throw new Error("toBig: value is fractional string");
  return BigInt(val);
};

/** Return JS number shifted by `decimals`.
 *  If `raw` is already fractional (string/number), simply Number(raw).
 */
export const shift = (
  raw: string | number | bigint,
  decimals: number
): number => {
  // fast path: already float → just Number()
  if (
    (typeof raw === "number") ||
    (typeof raw === "string" && raw.includes("."))
  ) {
    return Number(raw);
  }

  if (decimals === 0) return Number(raw);
  const factor = BigInt(10) ** BigInt(decimals);
  const big = toBig(raw);
  return Number(big) / Number(factor);
};

/** Human-readable token formatter with metric suffixes. */
export const formatToken = (
  raw: string | number | bigint,
  decimals: number,
  fraction = 2
): string => {
  const num = shift(raw, decimals);

  const withSuffix = (n: number, div: number, s: string) =>
    `${(n / div).toFixed(fraction)} ${s}`;

  if (num >= 1e12) return withSuffix(num, 1e12, "T");
  if (num >= 1e9) return withSuffix(num, 1e9, "B");
  if (num >= 1e6) return withSuffix(num, 1e6, "M");
  if (num >= 1e3) return withSuffix(num, 1e3, "K");

  return num.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: fraction,
  });
};

/** Percent stored with 1e18 precision → human string. */
export const formatPercent18 = (
  raw: string | number | bigint,
  fraction = 4
): string => `${(shift(raw, 18) * 100).toFixed(fraction)}%`;
