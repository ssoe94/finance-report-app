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
