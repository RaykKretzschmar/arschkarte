const SUFFIX_MULTIPLIERS: Array<{ pattern: RegExp; factor: number }> = [
  { pattern: /\s*(?:milliarden|milliarde|mrd\.?)$/i, factor: 1_000_000_000 },
  { pattern: /\s*(?:millionen|million|mio\.?)$/i, factor: 1_000_000 },
  { pattern: /\s*(?:tausend|tsd\.?|k)$/i, factor: 1_000 },
];

/**
 * Parses a German or international numeric string into a JavaScript number.
 * Returns `null` if the string is empty, contains unsupported units/words,
 * or cannot be unambiguously interpreted as a finite number.
 */
export function parseGermanNumber(raw: string | null | undefined): number | null {
  if (raw == null) return null;
  let cleaned = raw
    .trim()
    .replace(/\u2212/g, '-') // Unicode minus
    .replace(/[\u00A0\u202F\s']/g, ''); // spaces, NBSP, narrow NBSP, apostrophes

  if (cleaned.length === 0) return null;

  // Reject time formats like 12:30 or ratios like 3/4
  if (cleaned.includes(':') || cleaned.includes('/')) return null;

  // Optional sign
  let sign = 1;
  if (cleaned.startsWith('-')) {
    sign = -1;
    cleaned = cleaned.slice(1);
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1);
  }
  if (cleaned.length === 0) return null;

  // Optional trailing percentage sign (kept as numeric value, e.g. "42,5%" -> 42.5)
  if (cleaned.endsWith('%')) {
    cleaned = cleaned.slice(0, -1);
    if (cleaned.length === 0) return null;
  }

  // Optional German/common magnitude suffixes
  let multiplier = 1;
  for (const { pattern, factor } of SUFFIX_MULTIPLIERS) {
    if (pattern.test(cleaned)) {
      multiplier = factor;
      cleaned = cleaned.replace(pattern, '');
      break;
    }
  }

  if (cleaned.length === 0) return null;

  // Must now contain only digits, dots, and commas
  if (!/^[0-9.,]+$/.test(cleaned)) return null;

  const hasDot = cleaned.includes('.');
  const hasComma = cleaned.includes(',');
  let normalized: string;

  if (hasDot && hasComma) {
    const lastDot = cleaned.lastIndexOf('.');
    const lastComma = cleaned.lastIndexOf(',');
    if (lastComma > lastDot) {
      // German style: 1.234.567,89
      const [intPart, fracPart] = cleaned.split(',');
      if (cleaned.split(',').length !== 2) return null;
      if (!/^\d{1,3}(\.\d{3})+$/.test(intPart)) return null;
      if (!/^\d+$/.test(fracPart)) return null;
      normalized = `${intPart.replace(/\./g, '')}.${fracPart}`;
    } else {
      // US/UK style: 1,234,567.89
      const [intPart, fracPart] = cleaned.split('.');
      if (cleaned.split('.').length !== 2) return null;
      if (!/^\d{1,3}(,\d{3})+$/.test(intPart)) return null;
      if (!/^\d+$/.test(fracPart)) return null;
      normalized = `${intPart.replace(/,/g, '')}.${fracPart}`;
    }
  } else if (hasComma) {
    const parts = cleaned.split(',');
    if (parts.length > 2) {
      // Multiple commas: only valid as US thousands separator
      if (!/^\d{1,3}(,\d{3})+$/.test(cleaned)) return null;
      normalized = cleaned.replace(/,/g, '');
    } else {
      // Single comma: German decimal separator (e.g. 3,5 or 1,250)
      if (!/^\d+,\d+$/.test(cleaned)) return null;
      normalized = cleaned.replace(',', '.');
    }
  } else if (hasDot) {
    const parts = cleaned.split('.');
    if (parts.length > 2) {
      // Multiple dots: German thousands separator (e.g. 1.000.000)
      if (!/^\d{1,3}(\.\d{3})+$/.test(cleaned)) return null;
      normalized = cleaned.replace(/\./g, '');
    } else if (/^[1-9]\d{0,2}\.\d{3}$/.test(cleaned)) {
      // Single dot with exact 3-digit group and non-zero leading digits (e.g. 1.500, 12.000)
      normalized = cleaned.replace('.', '');
    } else {
      // Decimal dot (e.g. 3.14, 0.500, 1234.5)
      if (!/^\d+\.\d+$/.test(cleaned)) return null;
      normalized = cleaned;
    }
  } else {
    normalized = cleaned;
  }

  const base = Number(normalized);
  if (!Number.isFinite(base)) return null;

  const result = sign * base * multiplier;
  if (!Number.isFinite(result)) return null;

  // Avoid negative zero
  return Object.is(result, -0) ? 0 : result;
}

const germanFormatterCache = new Map<number, Intl.NumberFormat>();

function getFormatter(maxFractionDigits: number): Intl.NumberFormat {
  let fmt = germanFormatterCache.get(maxFractionDigits);
  if (!fmt) {
    fmt = new Intl.NumberFormat('de-DE', {
      maximumFractionDigits: maxFractionDigits,
    });
    germanFormatterCache.set(maxFractionDigits, fmt);
  }
  return fmt;
}

export function formatGermanNumber(value: number, maxFractionDigits = 4): string {
  if (!Number.isFinite(value)) return '–';
  // Guard tiny floating point artifacts like 0.30000000000000004
  const rounded = Math.abs(value) < 1e-12 ? 0 : Number(value.toPrecision(12));
  return getFormatter(maxFractionDigits).format(rounded);
}
