import type { AlertPriority, EntityCode, TagClass } from "../types";

export type ReportFactContract = {
  salesTotal: number | null;
  grossProfit: number | null;
  variableCost: number | null;
  fixedCost: number | null;
  semiFixedCost: number | null;
  discretionaryCost: number | null;
  contributionMargin: number | null;
  contributionMarginRatio: number | null;
  operatingProfit: number | null;
  operatingMargin: number | null;
  variableCostRatio: number | null;
  fixedCostRatio: number | null;
  bepSales: number | null;
  safetyMargin: number | null;
};

export type ReportBaseFactContract = ReportFactContract & {
  monthKey: string;
  entityCode: EntityCode;
};

export type ReportDeltaContract = {
  baseMonthKey: string | null;
  baseFact: ReportBaseFactContract | null;
  salesDelta: number | null;
  salesDeltaRatio: number | null;
  operatingProfitDelta: number | null;
  operatingMarginDelta: number | null;
};

export type ReportAlertContract = {
  priority: AlertPriority;
  ruleCode: string;
  description: string;
  actualValue: number | null;
  baselineValue: number | null;
  deltaValue: number | null;
};

export type SimilarMonthContract = {
  monthKey: string;
  entityCode: EntityCode;
  rankOrder: number;
  matchType: "tolerance" | "nearest";
  salesGapAbs: number | null;
  salesGapPct: number | null;
  salesTotal: number | null;
  operatingProfit: number | null;
  operatingMargin: number | null;
  variableCostRatio: number | null;
  fixedCostRatio: number | null;
};

export type ReportSnapshotContract = {
  id: string;
  reportType: "executive_summary" | "detailed_report";
  inputHash: string;
  generatedAt: string;
  markdownBody: string | null;
};

export type ExecutiveSummarySectionContract = {
  title: string;
  points: string[];
};

export type ExecutiveSummaryPayloadContract = {
  monthKey: string;
  entityCode: EntityCode;
  oneLineSummary: string;
  kpiCallouts: Array<{
    label: string;
    value: number | null;
    unit: "amount" | "ratio";
    commentary: string;
  }>;
  sections: ExecutiveSummarySectionContract[];
  actions: string[];
  generatedAt: string;
};

export type ReportApiResponse = {
  monthKey: string;
  entityCode: EntityCode;
  status: "ready" | "warning" | "error";
  available: boolean;
  snapshot: {
    workbookId: string;
    sourceFileName: string;
    snapshotYear: number | null;
    snapshotMonth: number | null;
    parserVersion: string;
  };
  fact: ReportFactContract;
  previousMonthFact: ReportBaseFactContract | null;
  sameMonthLastYearFact: ReportBaseFactContract | null;
  mom: ReportDeltaContract;
  yoy: ReportDeltaContract;
  alerts: ReportAlertContract[];
  similarMonths: SimilarMonthContract[];
  reportSnapshot: ReportSnapshotContract | null;
};

export type CompareTargetContract = {
  salesTotal: number | null;
  operatingProfit: number | null;
  operatingMargin: number | null;
  variableCostRatio: number | null;
  fixedCostRatio: number | null;
};

export type CompareRawMetricContract = {
  metricKey: string;
  sourceLabel: string;
  tagClass: TagClass;
  targetAmountValue: number | null;
  targetRatioValue: number | null;
  matchAmountValue: number | null;
  matchRatioValue: number | null;
  deltaAmountValue: number | null;
  deltaRatioValue: number | null;
};

export type CompareRawComparisonContract = {
  matchMonthKey: string;
  entityCode: EntityCode;
  metrics: CompareRawMetricContract[];
};

export type CompareApiResponse = {
  monthKey: string;
  entityCode: EntityCode;
  target: CompareTargetContract;
  matches: SimilarMonthContract[];
  rawComparison: CompareRawComparisonContract[];
};

export type MonthSummaryContract = {
  monthKey: string;
  available: boolean;
  hasAlert: boolean;
  salesTotal: number | null;
  operatingProfit: number | null;
  operatingMargin: number | null;
};

export type MonthsApiResponse = {
  months: MonthSummaryContract[];
};

export type UploadHistoryContract = {
  id: string;
  sourceFileName: string;
  status: "ready" | "warning" | "error";
  uploadedAt: string;
  parserVersion: string;
};

export type UploadsApiResponse = {
  uploads: UploadHistoryContract[];
};

export type UploadPostSuccessResponse = {
  ok: true;
  workbookId: string;
  monthCount: number;
  warnings: number;
  savedPath: string;
};

export type ApiErrorResponse = {
  message: string;
};

export type UploadPostErrorResponse = {
  ok: false;
  message: string;
};

export type ReportGenerateApiResponse = {
  ok: true;
  generated: boolean;
  monthKey: string;
  entityCode: EntityCode;
  reportSnapshot: ReportSnapshotContract;
  executiveSummary: ExecutiveSummaryPayloadContract;
};

export type ReportGenerateLlmDeferredResponse = {
  ok: false;
  monthKey: string;
  entityCode: EntityCode;
  status: "deferred";
  blockedBy: "llm_server_not_configured";
  provider: null;
  message: string;
};
