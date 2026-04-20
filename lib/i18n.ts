export type Locale = "ko" | "zh";

export function normalizeLocale(value: string | null | undefined): Locale {
  return value === "zh" ? "zh" : "ko";
}

export function pick<T>(locale: Locale, value: { ko: T; zh: T }): T {
  return value[locale];
}

export function formatPriorityLabel(locale: Locale, priority: "high" | "medium" | "watch") {
  const labels = {
    ko: {
      high: "높음",
      medium: "중간",
      watch: "관찰"
    },
    zh: {
      high: "高",
      medium: "中",
      watch: "观察"
    }
  };

  return labels[locale][priority];
}

export function formatUploadStatus(locale: Locale, status: string) {
  const labels = {
    ready: { ko: "준비 완료", zh: "已就绪" },
    warning: { ko: "경고", zh: "警告" },
    error: { ko: "오류", zh: "错误" }
  } as const;

  const matched = labels[status as keyof typeof labels];
  return matched ? matched[locale] : status;
}

export function localizeAlertDescription(
  locale: Locale,
  ruleCode: string,
  fallback: string
) {
  const mapped: Record<string, { ko: string; zh: string }> = {
    op_margin_non_positive: {
      ko: "영업이익률이 0 이하로 떨어져 즉시 점검이 필요합니다.",
      zh: "营业利润率降至 0 或以下，需要立即复盘。"
    },
    profit_down_while_sales_flat: {
      ko: "매출은 비슷한 수준인데 영업이익이 하락해 원가 구조 악화 가능성이 있습니다.",
      zh: "销售额基本持平但营业利润下滑，提示成本结构可能恶化。"
    },
    fixed_cost_ratio_up: {
      ko: "고정비 부담이 전월 대비 상승했습니다.",
      zh: "固定费用负担较上月上升。"
    }
  };

  return mapped[ruleCode]?.[locale] ?? fallback;
}
