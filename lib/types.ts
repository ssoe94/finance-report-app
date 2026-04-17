export type EntityCode = "TOTAL" | "MNT" | "NT" | "PN" | "ES" | "HT";

export type AlertPriority = "high" | "medium" | "watch";

export type TagClass =
  | "variable"
  | "core_fixed"
  | "semi_fixed"
  | "discretionary"
  | "unknown";

export type SourceWorkbookRecord = {
  id: string;
  sourceFileName: string;
  sourcePath: string;
  fileHash: string;
  snapshotYear: number | null;
  snapshotMonth: number | null;
  uploadedAt: string;
  parserVersion: string;
  status: "ready" | "warning" | "error";
};

export type MonthlyRawMetric = {
  metricKey: string;
  sourceLabel: string;
  amountValue: number | null;
  ratioValue: number | null;
  tagClass: TagClass;
};

export type MonthlyFact = {
  monthKey: string;
  entityCode: EntityCode;
  sourceSheet: string;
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
  isAvailable: boolean;
  rawMetrics: MonthlyRawMetric[];
};

export type ValidationResult = {
  severity: "error" | "warning" | "info";
  ruleCode: string;
  message: string;
  monthKey?: string | null;
  entityCode?: EntityCode | null;
};

export type ParserOutput = {
  workbook: Omit<
    SourceWorkbookRecord,
    "id" | "uploadedAt" | "sourcePath" | "fileHash"
  >;
  monthFacts: MonthlyFact[];
  validation: ValidationResult[];
};

export type AlertResult = {
  monthKey: string;
  entityCode: EntityCode;
  priority: AlertPriority;
  ruleCode: string;
  metricName: string;
  actualValue: number | null;
  baselineValue: number | null;
  deltaValue: number | null;
  description: string;
};

export type UploadHistoryItem = {
  id: string;
  sourceFileName: string;
  status: "ready" | "warning" | "error";
  uploadedAt: string;
  parserVersion: string;
};
