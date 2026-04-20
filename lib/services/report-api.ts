import {
  getCanonicalMonthlyFact,
  getLatestReportSnapshot,
  getMonthlyAlerts,
  getMonthlyRawMetrics,
  getSimilarMonths
} from "../repository";
import {
  roundAmount,
  roundDynamicMetric,
  roundRatioDecimal
} from "../format";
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
  ReportFactContract,
  ReportSnapshotContract
} from "../contracts/api";
import type { EntityCode, MonthlyRawMetric } from "../types";

function toReportFact(
  fact: ReturnType<typeof getCanonicalMonthlyFact>
): ReportFactContract | null {
  if (!fact) {
    return null;
  }

  return {
    salesTotal: roundAmount(fact.salesTotal),
    grossProfit: roundAmount(fact.grossProfit),
    variableCost: roundAmount(fact.variableCost),
    fixedCost: roundAmount(fact.fixedCost),
    semiFixedCost: roundAmount(fact.semiFixedCost),
    discretionaryCost: roundAmount(fact.discretionaryCost),
    contributionMargin: roundAmount(fact.contributionMargin),
    contributionMarginRatio: roundRatioDecimal(fact.contributionMarginRatio),
    operatingProfit: roundAmount(fact.operatingProfit),
    operatingMargin: roundRatioDecimal(fact.operatingMargin),
    variableCostRatio: roundRatioDecimal(fact.variableCostRatio),
    fixedCostRatio: roundRatioDecimal(fact.fixedCostRatio),
    bepSales: roundAmount(fact.bepSales),
    safetyMargin: roundRatioDecimal(fact.safetyMargin)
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
  base: ReturnType<typeof getCanonicalMonthlyFact>
): ReportDeltaContract {
  if (!target || !base) {
    return {
      baseMonthKey: null,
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
    salesDelta: roundAmount(salesDelta),
    salesDeltaRatio: roundRatioDecimal(salesDeltaRatio),
    operatingProfitDelta: roundAmount(operatingProfitDelta),
    operatingMarginDelta: roundRatioDecimal(operatingMarginDelta)
  };
}

function indexRawMetricsByKey(metrics: MonthlyRawMetric[]) {
  return new Map(metrics.map((metric) => [metric.metricKey, metric]));
}

function toReportSnapshot(
  snapshot: ReturnType<typeof getLatestReportSnapshot>
): ReportSnapshotContract | null {
  if (!snapshot) {
    return null;
  }

  return {
    id: snapshot.id,
    reportType: snapshot.reportType,
    inputHash: snapshot.inputHash,
    generatedAt: snapshot.generatedAt,
    markdownBody: snapshot.markdownBody
  };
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
      targetAmountValue: roundAmount(targetAmountValue),
      targetRatioValue: roundRatioDecimal(targetRatioValue),
      matchAmountValue: roundAmount(matchAmountValue),
      matchRatioValue: roundRatioDecimal(matchRatioValue),
      deltaAmountValue:
        targetAmountValue !== null && matchAmountValue !== null
          ? roundAmount(targetAmountValue - matchAmountValue)
          : null,
      deltaRatioValue:
        targetRatioValue !== null && matchRatioValue !== null
          ? roundRatioDecimal(targetRatioValue - matchRatioValue)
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
    mom: buildDelta(selected, previousMonthFact),
    yoy: buildDelta(selected, sameMonthLastYearFact),
    alerts: getMonthlyAlerts(monthKey).map((alert) => ({
      priority: alert.priority,
      ruleCode: alert.rule_code,
      description: alert.description,
      actualValue: roundDynamicMetric(alert.actual_value),
      baselineValue: roundDynamicMetric(alert.baseline_value),
      deltaValue: roundDynamicMetric(alert.delta_value)
    })),
    similarMonths: getSimilarMonths(monthKey, 3, entityCode).map((item) => ({
      monthKey: item.monthKey,
      entityCode: item.entityCode,
      rankOrder: item.rankOrder,
      matchType: item.matchType,
      salesGapAbs: roundAmount(item.salesGapAbs),
      salesGapPct: roundRatioDecimal(item.salesGapPct),
      salesTotal: roundAmount(item.salesTotal),
      operatingProfit: roundAmount(item.operatingProfit),
      operatingMargin: roundRatioDecimal(item.operatingMargin),
      variableCostRatio: roundRatioDecimal(item.variableCostRatio),
      fixedCostRatio: roundRatioDecimal(item.fixedCostRatio)
    })),
    reportSnapshot: toReportSnapshot(getLatestReportSnapshot(monthKey, entityCode))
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
    salesGapAbs: roundAmount(item.salesGapAbs),
    salesGapPct: roundRatioDecimal(item.salesGapPct),
    salesTotal: roundAmount(item.salesTotal),
    operatingProfit: roundAmount(item.operatingProfit),
    operatingMargin: roundRatioDecimal(item.operatingMargin),
    variableCostRatio: roundRatioDecimal(item.variableCostRatio),
    fixedCostRatio: roundRatioDecimal(item.fixedCostRatio)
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
      salesTotal: roundAmount(target.salesTotal),
      operatingProfit: roundAmount(target.operatingProfit),
      operatingMargin: roundRatioDecimal(target.operatingMargin),
      variableCostRatio: roundRatioDecimal(target.variableCostRatio),
      fixedCostRatio: roundRatioDecimal(target.fixedCostRatio)
    },
    matches,
    rawComparison
  };
}
