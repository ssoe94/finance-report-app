export function formatCurrencyCompact(value: number | null): string {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }

  const tenThousands = value / 10_000;
  return `${tenThousands.toFixed(1)} x10k RMB`;
}

export function formatPercent(value: number | null): string {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }

  return `${(value * 100).toFixed(1)}%`;
}

function roundTo(value: number | null, digits: number): number | null {
  if (value === null || Number.isNaN(value)) {
    return null;
  }

  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function roundAmount(value: number | null): number | null {
  return roundTo(value, 2);
}

export function roundRatioDecimal(value: number | null): number | null {
  return roundTo(value, 4);
}

export function roundDynamicMetric(value: number | null): number | null {
  if (value === null || Number.isNaN(value)) {
    return null;
  }

  if (Math.abs(value) < 1) {
    return roundRatioDecimal(value);
  }

  return roundAmount(value);
}
