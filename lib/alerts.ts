import type { AlertResult, MonthlyFact } from "./types";

export function buildAlertsForFacts(facts: MonthlyFact[]): AlertResult[] {
  const sorted = [...facts].sort((a, b) => a.monthKey.localeCompare(b.monthKey));

  return sorted.flatMap((fact, index) => {
    const previous = sorted[index - 1];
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
          "Operating margin fell to zero or below and needs immediate review."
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
            "Sales stayed roughly flat while operating profit fell, suggesting cost structure deterioration."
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
          description: "Fixed cost burden increased versus the prior month."
        });
      }
    }

    return alerts;
  });
}
