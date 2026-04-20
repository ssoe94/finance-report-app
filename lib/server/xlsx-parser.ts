import path from "node:path";
import * as XLSX from "xlsx";
import type { MonthlyFact, MonthlyRawMetric, ParserOutput, TagClass } from "../types";

const MONTH_HEADER_RE = /(\d{1,2})月\s*实绩/;

type SnapshotInfo = {
  snapshotYear: number;
  snapshotMonth: number;
};

type ParsedRow = {
  rowNumber: number;
  values: unknown[];
  label: string;
  normalizedLabel: string;
};

type AmountColumn = {
  columnIndex: number;
  monthNumber: number;
  monthKey: string;
  headerLabel: string;
};

type MetricDef = {
  metricKey: string;
  labels: string[];
  tagClass: TagClass;
  occurrence?: "first" | "last";
  signedForDiscretionary?: boolean;
};

const RAW_METRIC_DEFS: MetricDef[] = [
  {
    metricKey: "sales_total",
    labels: ["销售总额"],
    tagClass: "unknown"
  },
  {
    metricKey: "gross_profit",
    labels: ["销售毛利"],
    tagClass: "unknown"
  },
  {
    metricKey: "raw_material_cost",
    labels: ["原材料费"],
    tagClass: "variable"
  },
  {
    metricKey: "sub_material_cost",
    labels: ["副材料费"],
    tagClass: "variable"
  },
  {
    metricKey: "semi_finished_cost",
    labels: ["半成品"],
    tagClass: "variable"
  },
  {
    metricKey: "regular_employee_cost",
    labels: ["正式员工"],
    tagClass: "core_fixed"
  },
  {
    metricKey: "hourly_worker_cost",
    labels: ["小时工"],
    tagClass: "variable"
  },
  {
    metricKey: "manufacturing_expense",
    labels: ["制造费用"],
    tagClass: "unknown"
  },
  {
    metricKey: "repair_supply_cost",
    labels: ["修理消耗费用"],
    tagClass: "semi_fixed"
  },
  {
    metricKey: "depreciation_cost",
    labels: ["折旧费"],
    tagClass: "core_fixed"
  },
  {
    metricKey: "external_processing_cost",
    labels: ["外部加工费"],
    tagClass: "semi_fixed"
  },
  {
    metricKey: "electricity_cost",
    labels: ["电费"],
    tagClass: "semi_fixed"
  },
  {
    metricKey: "social_insurance_cost",
    labels: ["社会保险费"],
    tagClass: "core_fixed"
  },
  {
    metricKey: "plant_welfare",
    labels: ["福利费"],
    tagClass: "core_fixed",
    occurrence: "first"
  },
  {
    metricKey: "rent_cost",
    labels: ["租赁费"],
    tagClass: "core_fixed"
  },
  {
    metricKey: "other_mfg",
    labels: ["其他"],
    tagClass: "semi_fixed",
    occurrence: "first"
  },
  {
    metricKey: "sales_expense",
    labels: ["销售费用"],
    tagClass: "core_fixed"
  },
  {
    metricKey: "admin_finance_expense",
    labels: ["管理，财务费用"],
    tagClass: "unknown"
  },
  {
    metricKey: "salary",
    labels: ["工资"],
    tagClass: "core_fixed"
  },
  {
    metricKey: "welfare",
    labels: ["福利费"],
    tagClass: "core_fixed",
    occurrence: "last"
  },
  {
    metricKey: "office_expense",
    labels: ["办公费"],
    tagClass: "semi_fixed"
  },
  {
    metricKey: "entertainment_expense",
    labels: ["业务招待费"],
    tagClass: "semi_fixed"
  },
  {
    metricKey: "vehicle_expense",
    labels: ["车费"],
    tagClass: "semi_fixed"
  },
  {
    metricKey: "bank_interest",
    labels: ["银行利息等", "银行利息"],
    tagClass: "core_fixed"
  },
  {
    metricKey: "other_sga",
    labels: ["其他"],
    tagClass: "semi_fixed",
    occurrence: "last"
  },
  {
    metricKey: "sales_profit",
    labels: ["销售利润"],
    tagClass: "unknown"
  },
  {
    metricKey: "other_operating_income",
    labels: ["其他业务收入/营业外收入", "其他业务收入"],
    tagClass: "discretionary",
    signedForDiscretionary: true
  },
  {
    metricKey: "other_operating_expense",
    labels: ["其他业务支出/营业外支出", "其他业务支出"],
    tagClass: "discretionary",
    signedForDiscretionary: true
  },
  {
    metricKey: "profit_total",
    labels: ["利润总额"],
    tagClass: "unknown"
  }
];

function normalizeLabel(value: unknown) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/（/g, "(")
    .replace(/）/g, ")")
    .replace(/，/g, ",");
}

function parseNumeric(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().replace(/,/g, "");
  if (!normalized || normalized === "-" || normalized === "#DIV/0!") {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseSnapshotFromFileName(sourceFileName: string): SnapshotInfo {
  const match = sourceFileName.match(/(20\d{2})(0[1-9]|1[0-2])/);
  if (!match) {
    throw new Error(`Could not resolve snapshot year/month from ${sourceFileName}.`);
  }

  return {
    snapshotYear: Number(match[1]),
    snapshotMonth: Number(match[2])
  };
}

function findPrimarySheetName(workbook: XLSX.WorkBook) {
  const preferred = workbook.SheetNames.find(
    (sheetName) =>
      sheetName.includes("月") || sheetName.includes("合计") || sheetName.includes("月）")
  );

  return preferred ?? workbook.SheetNames[0];
}

function resolveRowLabel(row: unknown[]) {
  const labelCandidates = [row[2], row[1], row[0]];
  for (const candidate of labelCandidates) {
    const normalized = normalizeLabel(candidate);
    if (normalized) {
      return String(candidate).trim();
    }
  }

  return "";
}

function buildParsedRows(rows: unknown[][]) {
  return rows
    .map((values, index) => {
      const label = resolveRowLabel(values);
      return {
        rowNumber: index + 1,
        values,
        label,
        normalizedLabel: normalizeLabel(label)
      } satisfies ParsedRow;
    })
    .filter((row) => row.normalizedLabel.length > 0);
}

function findMonthHeaderRow(rows: unknown[][]) {
  const candidateIndex = rows.findIndex((row) => {
    const monthHeaders = row.filter(
      (cell) => typeof cell === "string" && MONTH_HEADER_RE.test(cell)
    );
    return monthHeaders.length >= 2;
  });

  if (candidateIndex < 0) {
    throw new Error("Could not locate the workbook month header row.");
  }

  return candidateIndex;
}

function resolveMonthKey(
  snapshot: SnapshotInfo,
  monthNumber: number
) {
  const year =
    snapshot.snapshotMonth <= 3 && monthNumber > snapshot.snapshotMonth
      ? snapshot.snapshotYear - 1
      : snapshot.snapshotYear;

  return `${year}-${String(monthNumber).padStart(2, "0")}`;
}

function extractAmountColumns(rows: unknown[][], snapshot: SnapshotInfo) {
  const headerRowIndex = findMonthHeaderRow(rows);
  const amountRowIndex = headerRowIndex + 1;
  const headerRow = rows[headerRowIndex] ?? [];
  const amountRow = rows[amountRowIndex] ?? [];
  const columns: AmountColumn[] = [];

  headerRow.forEach((cell, columnIndex) => {
    if (typeof cell !== "string") {
      return;
    }

    const match = cell.match(MONTH_HEADER_RE);
    if (!match) {
      return;
    }

    if (normalizeLabel(amountRow[columnIndex]) !== normalizeLabel("金 额")) {
      return;
    }

    const monthNumber = Number(match[1]);
    columns.push({
      columnIndex,
      monthNumber,
      monthKey: resolveMonthKey(snapshot, monthNumber),
      headerLabel: cell.trim()
    });
  });

  if (columns.length === 0) {
    throw new Error("No valid amount month columns were found in the workbook.");
  }

  return columns;
}

function indexRowsByLabel(parsedRows: ParsedRow[]) {
  const index = new Map<string, ParsedRow[]>();

  for (const row of parsedRows) {
    const existing = index.get(row.normalizedLabel) ?? [];
    existing.push(row);
    index.set(row.normalizedLabel, existing);
  }

  return index;
}

function getRowOccurrence(
  rowIndex: Map<string, ParsedRow[]>,
  labels: string[],
  occurrence: "first" | "last" = "first"
) {
  for (const label of labels) {
    const matches = rowIndex.get(normalizeLabel(label));
    if (!matches || matches.length === 0) {
      continue;
    }

    return occurrence === "last" ? matches[matches.length - 1] : matches[0];
  }

  return null;
}

function buildRawMetricsForColumn(
  rowIndex: Map<string, ParsedRow[]>,
  columnIndex: number
) {
  const metrics: MonthlyRawMetric[] = [];

  for (const def of RAW_METRIC_DEFS) {
    const row = getRowOccurrence(rowIndex, def.labels, def.occurrence);
    if (!row) {
      continue;
    }

    metrics.push({
      metricKey: def.metricKey,
      sourceLabel: row.label,
      amountValue: parseNumeric(row.values[columnIndex]),
      ratioValue: parseNumeric(row.values[columnIndex + 1]),
      tagClass: def.tagClass
    });
  }

  return metrics;
}

function getMetricAmount(metrics: MonthlyRawMetric[], metricKey: string) {
  const metric = metrics.find((item) => item.metricKey === metricKey);
  return metric?.amountValue ?? null;
}

function sumMetricAmounts(
  metrics: MonthlyRawMetric[],
  metricKeys: string[]
) {
  const values = metricKeys
    .map((metricKey) => getMetricAmount(metrics, metricKey))
    .filter((value): value is number => value !== null);

  if (values.length === 0) {
    return null;
  }

  return values.reduce((sum, value) => sum + value, 0);
}

function sumDiscretionaryCosts(metrics: MonthlyRawMetric[]) {
  let hasValue = false;
  let total = 0;

  for (const def of RAW_METRIC_DEFS) {
    if (!def.signedForDiscretionary) {
      continue;
    }

    const value = getMetricAmount(metrics, def.metricKey);
    if (value === null) {
      continue;
    }

    hasValue = true;
    total += def.metricKey === "other_operating_income" ? -value : value;
  }

  return hasValue ? total : null;
}

function divideOrNull(numerator: number | null, denominator: number | null) {
  if (numerator === null || denominator === null || denominator === 0) {
    return null;
  }

  return numerator / denominator;
}

function buildMonthlyFact(
  monthKey: string,
  rawMetrics: MonthlyRawMetric[]
) {
  const salesTotal = getMetricAmount(rawMetrics, "sales_total");
  const grossProfit = getMetricAmount(rawMetrics, "gross_profit");
  const operatingProfit = getMetricAmount(rawMetrics, "profit_total");

  const variableCost = sumMetricAmounts(rawMetrics, [
    "raw_material_cost",
    "sub_material_cost",
    "semi_finished_cost",
    "hourly_worker_cost"
  ]);

  const coreFixedCost = sumMetricAmounts(rawMetrics, [
    "regular_employee_cost",
    "depreciation_cost",
    "social_insurance_cost",
    "plant_welfare",
    "rent_cost",
    "sales_expense",
    "salary",
    "welfare",
    "bank_interest"
  ]);

  const semiFixedCost = sumMetricAmounts(rawMetrics, [
    "repair_supply_cost",
    "external_processing_cost",
    "electricity_cost",
    "other_mfg",
    "office_expense",
    "entertainment_expense",
    "vehicle_expense",
    "other_sga"
  ]);

  const fixedCost =
    coreFixedCost !== null || semiFixedCost !== null
      ? (coreFixedCost ?? 0) + (semiFixedCost ?? 0)
      : null;

  const discretionaryCost = sumDiscretionaryCosts(rawMetrics);
  const contributionMargin =
    salesTotal !== null && variableCost !== null ? salesTotal - variableCost : null;
  const contributionMarginRatio = divideOrNull(contributionMargin, salesTotal);
  const operatingMargin = divideOrNull(operatingProfit, salesTotal);
  const variableCostRatio = divideOrNull(variableCost, salesTotal);
  const fixedCostRatio = divideOrNull(fixedCost, salesTotal);
  const bepSales = divideOrNull(fixedCost, contributionMarginRatio);
  const safetyMargin =
    salesTotal !== null && bepSales !== null && salesTotal !== 0
      ? (salesTotal - bepSales) / salesTotal
      : null;

  const isAvailable =
    salesTotal !== null &&
    salesTotal !== 0 &&
    rawMetrics.some((metric) => metric.amountValue !== null && metric.amountValue !== 0);

  return {
    monthKey,
    entityCode: "TOTAL",
    sourceSheet: "primary_monthly_sheet",
    salesTotal,
    grossProfit,
    variableCost,
    fixedCost,
    semiFixedCost,
    discretionaryCost,
    contributionMargin,
    contributionMarginRatio,
    operatingProfit,
    operatingMargin,
    variableCostRatio,
    fixedCostRatio,
    bepSales,
    safetyMargin,
    isAvailable,
    rawMetrics
  } satisfies MonthlyFact;
}

function inferWorkbookStatus(validation: ParserOutput["validation"]) {
  if (validation.some((item) => item.severity === "error")) {
    return "error" as const;
  }

  if (validation.some((item) => item.severity === "warning")) {
    return "warning" as const;
  }

  return "ready" as const;
}

export function parseWorkbookFromPath(filePath: string): ParserOutput {
  const sourceFileName = path.basename(filePath);
  const snapshot = parseSnapshotFromFileName(sourceFileName);
  const workbook = XLSX.readFile(filePath, { raw: true, dense: false });
  const sheetName = findPrimarySheetName(workbook);
  const worksheet = workbook.Sheets[sheetName];

  if (!worksheet) {
    throw new Error(`Primary worksheet not found in ${sourceFileName}.`);
  }

  const rows = XLSX.utils.sheet_to_json(worksheet, {
    header: 1,
    raw: true,
    defval: null
  }) as unknown[][];

  const parsedRows = buildParsedRows(rows);
  const rowIndex = indexRowsByLabel(parsedRows);
  const amountColumns = extractAmountColumns(rows, snapshot);
  const validation: ParserOutput["validation"] = [];

  const requiredLabels = ["销售总额", "销售毛利", "利润总额"];
  const missingRequiredLabels = requiredLabels.filter(
    (label) => !getRowOccurrence(rowIndex, [label])
  );

  if (missingRequiredLabels.length > 0) {
    throw new Error(
      `Workbook is missing required rows: ${missingRequiredLabels.join(", ")}.`
    );
  }

  const monthFacts: MonthlyFact[] = [];

  for (const column of amountColumns) {
    const rawMetrics = buildRawMetricsForColumn(rowIndex, column.columnIndex);
    const fact = buildMonthlyFact(column.monthKey, rawMetrics);

    if (!fact.isAvailable) {
      validation.push({
        severity: "info",
        ruleCode: "placeholder_month_skipped",
        monthKey: column.monthKey,
        entityCode: "TOTAL",
        message: `${column.headerLabel} is present in the workbook but has no usable amount data.`
      });
      continue;
    }

    if (fact.salesTotal === null || fact.operatingProfit === null) {
      validation.push({
        severity: "warning",
        ruleCode: "missing_core_metric",
        monthKey: column.monthKey,
        entityCode: "TOTAL",
        message: `${column.monthKey} is missing one or more core KPI values.`
      });
    }

    monthFacts.push(fact);
  }

  if (monthFacts.length === 0) {
    throw new Error("Workbook did not yield any available month facts.");
  }

  return {
    workbook: {
      sourceFileName,
      snapshotYear: snapshot.snapshotYear,
      snapshotMonth: snapshot.snapshotMonth,
      parserVersion: "xlsx-v0.1",
      status: inferWorkbookStatus(validation)
    },
    monthFacts,
    validation
  };
}
