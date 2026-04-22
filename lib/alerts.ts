import type { AlertResult, MonthlyFact } from "./types";

export function buildAlertsForFacts(facts: MonthlyFact[]): AlertResult[] {
  const sorted = [...facts].sort((a, b) => {
    const entityOrder = a.entityCode.localeCompare(b.entityCode);
    if (entityOrder !== 0) {
      return entityOrder;
    }

    return a.monthKey.localeCompare(b.monthKey);
  });

  return sorted.flatMap((fact, index) => {
    const previous =
      sorted[index - 1]?.entityCode === fact.entityCode ? sorted[index - 1] : undefined;
    const alerts: AlertResult[] = [];

    if (fact.operatingMargin !== null && fact.operatingMargin <= 0) {
      alerts.push({
        monthKey: fact.monthKey,
        entityCode: fact.entityCode,
        priority: "high",
        ruleCode: "op_margin_non_positive",
        metricName: "operating_margin",
        actualValue: fact.operatingMargin,
        baselineValue: 0,
        deltaValue: fact.operatingMargin,
        description:
          "영업이익률이 0 이하로 떨어져 즉시 점검이 필요합니다。营业利润率降至 0 或以下，需要立即复盘。"
      });
    }

    if (
      previous &&
      fact.salesTotal !== null &&
      previous.salesTotal !== null &&
      fact.operatingProfit !== null &&
      previous.operatingProfit !== null
    ) {
      const salesDeltaRatio =
        previous.salesTotal === 0
          ? null
          : (fact.salesTotal - previous.salesTotal) / previous.salesTotal;
      const profitDeltaRatio =
        previous.operatingProfit === 0
          ? null
          : (fact.operatingProfit - previous.operatingProfit) /
            Math.abs(previous.operatingProfit);

      if (
        salesDeltaRatio !== null &&
        profitDeltaRatio !== null &&
        Math.abs(salesDeltaRatio) <= 0.03 &&
        profitDeltaRatio <= -0.1
      ) {
        alerts.push({
          monthKey: fact.monthKey,
          entityCode: fact.entityCode,
          priority: "medium",
          ruleCode: "profit_down_while_sales_flat",
          metricName: "operating_profit",
          actualValue: fact.operatingProfit,
          baselineValue: previous.operatingProfit,
          deltaValue: fact.operatingProfit - previous.operatingProfit,
          description:
            "매출은 비슷한 수준인데 영업이익이 하락해 원가 구조 악화 가능성이 있습니다。销售额基本持平但营业利润下滑，提示成本结构可能恶化。"
        });
      }

      if (
        fact.fixedCostRatio !== null &&
        previous.fixedCostRatio !== null &&
        fact.fixedCostRatio - previous.fixedCostRatio >= 0.02
      ) {
        alerts.push({
          monthKey: fact.monthKey,
          entityCode: fact.entityCode,
          priority: "watch",
          ruleCode: "fixed_cost_ratio_up",
          metricName: "fixed_cost_ratio",
          actualValue: fact.fixedCostRatio,
          baselineValue: previous.fixedCostRatio,
          deltaValue: fact.fixedCostRatio - previous.fixedCostRatio,
          description: "고정비 부담이 전월 대비 상승했습니다。固定费用负担较上月上升。"
        });
      }
    }

    return alerts;
  });
}
