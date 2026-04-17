import {
  getCanonicalMonthlyFact,
  getLatestReportSnapshot,
  getMonthlyAlerts,
  getMonthlyRawMetrics,
  getSimilarMonths
} from "../repository";
import {
  getPreviousMonthKey,
  getSameMonthLastYearKey,
  isValidMonthKey
} from "../month";
import type {
  CompareApiResponse,
  CompareRawComparisonContract,
  CompareRawMetricContract,
  ReportApiResponse,
  ReportBaseFactContract,
  ReportDeltaContract,
  ReportFactContract
} from "../contracts/api";
import type { EntityCode, MonthlyRawMetric } from "../types";

function toReportFact(
  fact: ReturnType<typeof getCanonicalMonthlyFact>
): ReportFactContract | null {
  if (!fact) {
    return null;
  }

  return {
    salesTotal: fact.salesTotal,
    grossProfit: fact.grossProfit,
    variableCost: fact.variableCost,
    fixedCost: fact.fixedCost,
    semiFixedCost: fact.semiFixedCost,
    discretionaryCost: fact.discretionaryCost,
    contributionMargin: fact.contributionMargin,
    contributionMarginRatio: fact.contributionMarginRatio,
    operatingProfit: fact.operatingProfit,
    operatingMargin: fact.operatingMargin,
    variableCostRatio: fact.variableCostRatio,
    fixedCostRatio: fact.fixedCostRatio,
    bepSales: fact.bepSales,
    safetyMargin: fact.safetyMargin
  };
}

function toReportBaseFact(
  fact: ReturnType<typeof getCanonicalMonthlyFact>
): ReportBaseFactContract | null {
  const metrics = toReportFact(fact);
  if (!fact || !metrics) {
    return null;
  }

  return {
    monthKey: fact.monthKey,
    entityCode: fact.entityCode,
    ...metrics
  };
}

function buildDelta(
  target: ReturnType<typeof getCanonicalMonthlyFact>,
  base: ReturnType<typeof getCanonicalMonthlyFact>,
  fallbackMonthKey: string | null
): ReportDeltaContract {
  if (!target || !base) {
    return {
      baseMonthKey: fallbackMonthKey,
      baseFact: null,
      salesDelta: null,
      salesDeltaRatio: null,
      operatingProfitDelta: null,
      operatingMarginDelta: null
    };
  }

  const salesDelta =
    target.salesTotal !== null && base.salesTotal !== null
      ? target.salesTotal - base.salesTotal
      : null;
  const salesDeltaRatio =
    salesDelta !== null && base.salesTotal !== null && base.salesTotal !== 0
      ? salesDelta / base.salesTotal
      : null;
  const operatingProfitDelta =
    target.operatingProfit !== null && base.operatingProfit !== null
      ? target.operatingProfit - base.operatingProfit
      : null;
  const operatingMarginDelta =
    target.operatingMargin !== null && base.operatingMargin !== null
      ? target.operatingMargin - base.operatingMargin
      : null;

  return {
    baseMonthKey: base.monthKey,
    baseFact: toReportBaseFact(base),
    salesDelta,
    salesDeltaRatio,
    operatingProfitDelta,
    operatingMarginDelta
  };
}

function indexRawMetricsByKey(metrics: MonthlyRawMetric[]) {
  return new Map(metrics.map((metric) => [metric.metricKey, metric]));
}

function buildRawMetricComparison(
  targetMetrics: MonthlyRawMetric[],
  matchMetrics: MonthlyRawMetric[]
) {
  const targetByKey = indexRawMetricsByKey(targetMetrics);
  const matchByKey = indexRawMetricsByKey(matchMetrics);
  const metricKeys = [...new Set([...targetByKey.keys(), ...matchByKey.keys()])].sort();

  return metricKeys.map((metricKey) => {
    const targetMetric = targetByKey.get(metricKey);
    const matchMetric = matchByKey.get(metricKey);
    const targetAmountValue = targetMetric?.amountValue ?? null;
    const matchAmountValue = matchMetric?.amountValue ?? null;
    const targetRatioValue = targetMetric?.ratioValue ?? null;
    const matchRatioValue = matchMetric?.ratioValue ?? null;

    const comparison: CompareRawMetricContract = {
      metricKey,
      sourceLabel: targetMetric?.sourceLabel ?? matchMetric?.sourceLabel ?? metricKey,
      tagClass: targetMetric?.tagClass ?? matchMetric?.tagClass ?? "unknown",
      targetAmountValue,
      targetRatioValue,
      matchAmountValue,
      matchRatioValue,
      deltaAmountValue:
        targetAmountValue !== null && matchAmountValue !== null
          ? targetAmountValue - matchAmountValue
          : null,
      deltaRatioValue:
        targetRatioValue !== null && matchRatioValue !== null
          ? targetRatioValue - matchRatioValue
          : null
    };

    return comparison;
  });
}

export function getReportApiResponse(
  monthKey: string,
  entityCode: EntityCode = "TOTAL"
): ReportApiResponse | null {
  if (!isValidMonthKey(monthKey)) {
    return null;
  }

  const selected = getCanonicalMonthlyFact(monthKey, entityCode);
  if (!selected) {
    return null;
  }

  const previousMonthKey = getPreviousMonthKey(monthKey);
  const sameMonthLastYearKey = getSameMonthLastYearKey(monthKey);
  const previousMonthFact = previousMonthKey
    ? getCanonicalMonthlyFact(previousMonthKey, entityCode)
    : undefined;
  const sameMonthLastYearFact = sameMonthLastYearKey
    ? getCanonicalMonthlyFact(sameMonthLastYearKey, entityCode)
    : undefined;

  return {
    monthKey,
    entityCode,
    status: selected.status,
    available: Boolean(selected.isAvailable),
    snapshot: {
      workbookId: selected.workbookId,
      sourceFileName: selected.sourceFileName,
      snapshotYear: selected.snapshotYear,
      snapshotMonth: selected.snapshotMonth,
      parserVersion: selected.parserVersion
    },
    fact: toReportFact(selected) as ReportFactContract,
    previousMonthFact: toReportBaseFact(previousMonthFact),
    sameMonthLastYearFact: toReportBaseFact(sameMonthLastYearFact),
    mom: buildDelta(selected, previousMonthFact, previousMonthKey),
    yoy: buildDelta(selected, sameMonthLastYearFact, sameMonthLastYearKey),
    alerts: getMonthlyAlerts(monthKey).map((alert) => ({
      priority: alert.priority,
      ruleCode: alert.rule_code,
      description: alert.description,
      actualValue: alert.actual_value,
      baselineValue: alert.baseline_value,
      deltaValue: alert.delta_value
    })),
    similarMonths: getSimilarMonths(monthKey, 3, entityCode).map((item) => ({
      monthKey: item.monthKey,
      entityCode: item.entityCode,
      rankOrder: item.rankOrder,
      matchType: item.matchType,
      salesGapAbs: item.salesGapAbs,
      salesGapPct: item.salesGapPct,
      salesTotal: item.salesTotal,
      operatingProfit: item.operatingProfit,
      operatingMargin: item.operatingMargin,
      variableCostRatio: item.variableCostRatio,
      fixedCostRatio: item.fixedCostRatio
    })),
    reportSnapshot: getLatestReportSnapshot(monthKey, entityCode) ?? null
  };
}

export function getCompareApiResponse(
  monthKey: string,
  entityCode: EntityCode = "TOTAL"
): CompareApiResponse | null {
  if (!isValidMonthKey(monthKey)) {
    return null;
  }

  const target = getCanonicalMonthlyFact(monthKey, entityCode);
  if (!target) {
    return null;
  }

  const matches = getSimilarMonths(monthKey, 3, entityCode).map((item) => ({
    monthKey: item.monthKey,
    entityCode: item.entityCode,
    rankOrder: item.rankOrder,
    matchType: item.matchType,
    salesGapAbs: item.salesGapAbs,
    salesGapPct: item.salesGapPct,
    salesTotal: item.salesTotal,
    operatingProfit: item.operatingProfit,
    operatingMargin: item.operatingMargin,
    variableCostRatio: item.variableCostRatio,
    fixedCostRatio: item.fixedCostRatio
  }));

  const targetMetrics = getMonthlyRawMetrics(monthKey, entityCode);
  const rawComparison: CompareRawComparisonContract[] = matches.map((match) => ({
    matchMonthKey: match.monthKey,
    entityCode: match.entityCode,
    metrics: buildRawMetricComparison(
      targetMetrics,
      getMonthlyRawMetrics(match.monthKey, match.entityCode)
    )
  }));

  return {
    monthKey,
    entityCode,
    target: {
      salesTotal: target.salesTotal,
      operatingProfit: target.operatingProfit,
      operatingMargin: target.operatingMargin,
      variableCostRatio: target.variableCostRatio,
      fixedCostRatio: target.fixedCostRatio
    },
    matches,
    rawComparison
  };
}
