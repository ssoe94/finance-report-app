import path from "node:path";
import * as XLSX from "xlsx";
import type {
  EntityCode,
  MonthlyFact,
  MonthlyRawMetric,
  ParserOutput,
  TagClass
} from "../types";

const MONTH_HEADER_RE = /(\d{1,2})\s*\u6708/;
const AMOUNT_LABEL = "\u91d1\u989d";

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

type SheetTarget = {
  sheetName: string;
  entityCode: EntityCode;
  sheetRole: "total" | "entity";
};

type MetricDef = {
  metricKey: string;
  labels: string[];
  tagClass: TagClass;
  occurrence?: "first" | "last";
};

const LABELS = {
  totalSheet: "\u635f\u76ca\u5206\u6790\u0028\u6708",
  mntSheet: "\u635f\u76ca\u5206\u6790\u0028MNT\u0029",
  washerSheet: "\u635f\u76ca\u5206\u6790\u0028\u6d17\u738b\u0029",
  energySheet: "\u635f\u76ca\u5206\u6790\u0028\u5316\u5b66\u0029",
  huitongSheet: "\u635f\u76ca\u5206\u6790\u0028\u6c47\u901a\u0029",
  salesTotal: "\u9500\u552e\u603b\u989d",
  productSalesOwn: "\u4ea7\u54c1\u9500\u552e\u989d\u0028\u81ea\u4ea7\u0029",
  productCostOwn: "\u4ea7\u54c1\u9500\u552e\u6210\u672c\u0028\u81ea\u4ea7\u0029",
  productGrossOwn: "\u4ea7\u54c1\u9500\u552e\u6bdb\u5229\u0028\u81ea\u4ea7\u0029",
  productSalesOutsourced: "\u4ea7\u54c1\u9500\u552e\u989d\u0028\u5916\u53d1\u0029",
  productCostOutsourced: "\u4ea7\u54c1\u9500\u552e\u6210\u672c\u0028\u5916\u53d1\u0029",
  productGrossOutsourced: "\u4ea7\u54c1\u9500\u552e\u6bdb\u5229\u0028\u5916\u53d1\u0029",
  tradedSales: "\u5546\u54c1\u9500\u552e\u989d\u0028\u4e8c\u7ea7\u0029",
  tradedCost: "\u5546\u54c1\u9500\u552e\u6210\u672c\u0028\u4e8c\u7ea7\u0029",
  tradedGross: "\u5546\u54c1\u9500\u552e\u6bdb\u5229\u0028\u4e8c\u7ea7\u0029",
  grossProfit: "\u9500\u552e\u6bdb\u5229",
  productionAmount: "\u751f\u4ea7\u91d1\u989d",
  manufacturingCost: "\u5236\u9020\u6210\u672c",
  materialCost: "\u6750\u6599\u8d39",
  rawMaterialCost: "\u539f\u6750\u6599\u8d39",
  subMaterialCost: "\u526f\u6750\u6599\u8d39",
  semiFinishedCost: "\u534a\u6210\u54c1",
  laborCost: "\u4eba\u5de5\u8d39",
  regularEmployeeCost: "\u6b63\u5f0f\u5458\u5de5",
  hourlyWorkerCost: "\u5c0f\u65f6\u5de5",
  manufacturingExpense: "\u5236\u9020\u8d39\u7528",
  repairSupplyCost: "\u4fee\u7406\u6d88\u8017\u8d39\u7528",
  depreciationCost: "\u6298\u65e7\u8d39",
  externalProcessingCost: "\u5916\u90e8\u52a0\u5de5\u8d39",
  electricityCost: "\u7535\u8d39",
  socialInsuranceCost: "\u793e\u4f1a\u4fdd\u9669\u8d39",
  welfare: "\u798f\u5229\u8d39",
  rentCost: "\u79df\u8d41\u8d39",
  other: "\u5176\u4ed6",
  salesExpense: "\u9500\u552e\u8d39\u7528",
  adminFinanceExpense: "\u7ba1\u7406\u002c\u8d22\u52a1\u8d39\u7528",
  salary: "\u5de5\u8d44",
  officeExpense: "\u529e\u516c\u8d39",
  entertainmentExpense: "\u4e1a\u52a1\u62db\u5f85\u8d39",
  vehicleExpense: "\u8f66\u8d39",
  bankInterest: "\u94f6\u884c\u5229\u606f\u7b49",
  salesProfit: "\u9500\u552e\u5229\u6da6",
  otherIncome: "\u5176\u4ed6\u4e1a\u52a1\u6536\u5165\u002f\u8425\u4e1a\u5916\u6536\u5165",
  otherExpense: "\u5176\u4ed6\u4e1a\u52a1\u652f\u51fa\u002f\u8425\u4e1a\u5916\u652f\u51fa",
  profitTotal: "\u5229\u6da6\u603b\u989d"
} as const;

const RAW_METRIC_DEFS: MetricDef[] = [
  { metricKey: "sales_total", labels: [LABELS.salesTotal], tagClass: "unknown" },
  {
    metricKey: "product_sales_own",
    labels: [LABELS.productSalesOwn],
    tagClass: "unknown"
  },
  {
    metricKey: "product_sales_cost_own",
    labels: [LABELS.productCostOwn],
    tagClass: "unknown"
  },
  {
    metricKey: "product_gross_profit_own",
    labels: [LABELS.productGrossOwn],
    tagClass: "unknown"
  },
  {
    metricKey: "product_sales_outsourced",
    labels: [LABELS.productSalesOutsourced],
    tagClass: "unknown"
  },
  {
    metricKey: "product_sales_cost_outsourced",
    labels: [LABELS.productCostOutsourced],
    tagClass: "variable"
  },
  {
    metricKey: "product_gross_profit_outsourced",
    labels: [LABELS.productGrossOutsourced],
    tagClass: "unknown"
  },
  { metricKey: "traded_sales", labels: [LABELS.tradedSales], tagClass: "unknown" },
  { metricKey: "traded_cost", labels: [LABELS.tradedCost], tagClass: "variable" },
  { metricKey: "traded_gross_profit", labels: [LABELS.tradedGross], tagClass: "unknown" },
  { metricKey: "gross_profit", labels: [LABELS.grossProfit], tagClass: "unknown" },
  {
    metricKey: "production_amount",
    labels: [LABELS.productionAmount],
    tagClass: "unknown"
  },
  {
    metricKey: "manufacturing_cost",
    labels: [LABELS.manufacturingCost],
    tagClass: "unknown"
  },
  { metricKey: "material_cost", labels: [LABELS.materialCost], tagClass: "variable" },
  {
    metricKey: "raw_material_cost",
    labels: [LABELS.rawMaterialCost],
    tagClass: "variable"
  },
  {
    metricKey: "sub_material_cost",
    labels: [LABELS.subMaterialCost],
    tagClass: "variable"
  },
  {
    metricKey: "semi_finished_cost",
    labels: [LABELS.semiFinishedCost],
    tagClass: "variable"
  },
  { metricKey: "labor_cost", labels: [LABELS.laborCost], tagClass: "core_fixed" },
  {
    metricKey: "regular_employee_cost",
    labels: [LABELS.regularEmployeeCost],
    tagClass: "core_fixed"
  },
  {
    metricKey: "hourly_worker_cost",
    labels: [LABELS.hourlyWorkerCost],
    tagClass: "core_fixed"
  },
  {
    metricKey: "manufacturing_expense",
    labels: [LABELS.manufacturingExpense],
    tagClass: "unknown"
  },
  {
    metricKey: "repair_supply_cost",
    labels: [LABELS.repairSupplyCost],
    tagClass: "unknown"
  },
  {
    metricKey: "depreciation_cost",
    labels: [LABELS.depreciationCost],
    tagClass: "core_fixed"
  },
  {
    metricKey: "external_processing_cost",
    labels: [LABELS.externalProcessingCost],
    tagClass: "core_fixed"
  },
  {
    metricKey: "electricity_cost",
    labels: [LABELS.electricityCost],
    tagClass: "unknown"
  },
  {
    metricKey: "social_insurance_cost",
    labels: [LABELS.socialInsuranceCost],
    tagClass: "core_fixed"
  },
  {
    metricKey: "plant_welfare",
    labels: [LABELS.welfare],
    tagClass: "core_fixed",
    occurrence: "first"
  },
  { metricKey: "rent_cost", labels: [LABELS.rentCost], tagClass: "core_fixed" },
  {
    metricKey: "other_mfg",
    labels: [LABELS.other],
    tagClass: "core_fixed",
    occurrence: "first"
  },
  {
    metricKey: "sales_expense",
    labels: [LABELS.salesExpense],
    tagClass: "core_fixed"
  },
  {
    metricKey: "admin_finance_expense",
    labels: [LABELS.adminFinanceExpense],
    tagClass: "unknown"
  },
  { metricKey: "salary", labels: [LABELS.salary], tagClass: "core_fixed" },
  {
    metricKey: "welfare",
    labels: [LABELS.welfare],
    tagClass: "core_fixed",
    occurrence: "last"
  },
  {
    metricKey: "office_expense",
    labels: [LABELS.officeExpense],
    tagClass: "core_fixed"
  },
  {
    metricKey: "entertainment_expense",
    labels: [LABELS.entertainmentExpense],
    tagClass: "core_fixed"
  },
  {
    metricKey: "vehicle_expense",
    labels: [LABELS.vehicleExpense],
    tagClass: "core_fixed"
  },
  { metricKey: "bank_interest", labels: [LABELS.bankInterest], tagClass: "core_fixed" },
  {
    metricKey: "other_sga",
    labels: [LABELS.other],
    tagClass: "core_fixed",
    occurrence: "last"
  },
  { metricKey: "sales_profit", labels: [LABELS.salesProfit], tagClass: "unknown" },
  {
    metricKey: "other_operating_income",
    labels: [LABELS.otherIncome],
    tagClass: "discretionary"
  },
  {
    metricKey: "other_operating_expense",
    labels: [LABELS.otherExpense],
    tagClass: "discretionary"
  },
  { metricKey: "profit_total", labels: [LABELS.profitTotal], tagClass: "unknown" }
];

function normalizeLabel(value: unknown) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, "")
    .replace(/[()（）]/g, "")
    .replace(/[，]/g, ",")
    .replace(/\//g, "");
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
  const matches = [...sourceFileName.matchAll(/(20\d{2})(0[1-9]|1[0-2])/g)];
  const match = matches.at(-1);
  if (!match) {
    throw new Error(`Could not resolve snapshot year/month from ${sourceFileName}.`);
  }

  return {
    snapshotYear: Number(match[1]),
    snapshotMonth: Number(match[2])
  };
}

function normalizeSheetName(sheetName: string) {
  return normalizeLabel(sheetName);
}

function getSheetTarget(sheetName: string): SheetTarget | null {
  const normalized = normalizeSheetName(sheetName);

  if (normalized.includes(normalizeLabel(LABELS.totalSheet))) {
    return { sheetName, entityCode: "TOTAL", sheetRole: "total" };
  }

  if (normalized.includes(normalizeLabel(LABELS.mntSheet))) {
    return { sheetName, entityCode: "MNT", sheetRole: "entity" };
  }

  if (normalized.includes(normalizeLabel(LABELS.washerSheet))) {
    return { sheetName, entityCode: "NT", sheetRole: "entity" };
  }

  if (normalized.includes(normalizeLabel(LABELS.energySheet))) {
    return { sheetName, entityCode: "ES", sheetRole: "entity" };
  }

  if (normalized.includes(normalizeLabel(LABELS.huitongSheet))) {
    return { sheetName, entityCode: "HT", sheetRole: "entity" };
  }

  return null;
}

function findTargetSheets(workbook: XLSX.WorkBook) {
  const targets = workbook.SheetNames.map(getSheetTarget).filter(
    (target): target is SheetTarget => target !== null
  );

  const unique = new Map<EntityCode, SheetTarget>();
  for (const target of targets) {
    if (!unique.has(target.entityCode)) {
      unique.set(target.entityCode, target);
    }
  }

  if (!unique.has("TOTAL")) {
    const fallback = workbook.SheetNames[0];
    if (fallback) {
      unique.set("TOTAL", {
        sheetName: fallback,
        entityCode: "TOTAL",
        sheetRole: "total"
      });
    }
  }

  return [...unique.values()];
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

function resolveMonthKey(snapshot: SnapshotInfo, monthNumber: number) {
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

    if (normalizeLabel(amountRow[columnIndex]) !== normalizeLabel(AMOUNT_LABEL)) {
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

function sumNumbers(values: Array<number | null>) {
  const numbers = values.filter((value): value is number => value !== null);

  if (numbers.length === 0) {
    return null;
  }

  return numbers.reduce((sum, value) => sum + value, 0);
}

function sumMetricAmounts(metrics: MonthlyRawMetric[], metricKeys: string[]) {
  return sumNumbers(metricKeys.map((metricKey) => getMetricAmount(metrics, metricKey)));
}

function splitThresholdCost(amount: number | null, fixedThreshold: number) {
  if (amount === null) {
    return { fixed: null, variable: null };
  }

  const fixed = Math.min(amount, fixedThreshold);
  const variable = Math.max(amount - fixedThreshold, 0);
  return { fixed, variable };
}

function getElectricityFixedThreshold(monthKey: string) {
  return monthKey >= "2026-01" ? 80000 : 128000;
}

function makeCalculatedMetric(args: {
  metricKey: string;
  sourceLabel: string;
  amountValue: number | null;
  salesTotal: number | null;
  tagClass: TagClass;
}): MonthlyRawMetric {
  return {
    metricKey: args.metricKey,
    sourceLabel: args.sourceLabel,
    amountValue: args.amountValue,
    ratioValue:
      args.amountValue !== null && args.salesTotal !== null && args.salesTotal !== 0
        ? args.amountValue / args.salesTotal
        : null,
    tagClass: args.tagClass
  };
}

function appendCalculatedMetrics(
  monthKey: string,
  metrics: MonthlyRawMetric[],
  salesTotal: number | null
) {
  const repair = splitThresholdCost(getMetricAmount(metrics, "repair_supply_cost"), 100000);
  metrics.push(
    makeCalculatedMetric({
      metricKey: "repair_supply_fixed",
      sourceLabel: "repair_supply_cost fixed portion",
      amountValue: repair.fixed,
      salesTotal,
      tagClass: "semi_fixed"
    }),
    makeCalculatedMetric({
      metricKey: "repair_supply_variable",
      sourceLabel: "repair_supply_cost variable portion above 100000 RMB",
      amountValue: repair.variable,
      salesTotal,
      tagClass: "variable"
    })
  );

  const electricityThreshold = getElectricityFixedThreshold(monthKey);
  const electricity = splitThresholdCost(
    getMetricAmount(metrics, "electricity_cost"),
    electricityThreshold
  );
  metrics.push(
    makeCalculatedMetric({
      metricKey: "electricity_fixed",
      sourceLabel: `electricity fixed portion up to ${electricityThreshold} RMB`,
      amountValue: electricity.fixed,
      salesTotal,
      tagClass: "semi_fixed"
    }),
    makeCalculatedMetric({
      metricKey: "electricity_variable",
      sourceLabel: `electricity variable portion above ${electricityThreshold} RMB`,
      amountValue: electricity.variable,
      salesTotal,
      tagClass: "variable"
    })
  );

  const productSalesCostOwn = getMetricAmount(metrics, "product_sales_cost_own");
  const knownOwnCost = sumMetricAmounts(metrics, [
    "raw_material_cost",
    "sub_material_cost",
    "semi_finished_cost",
    "regular_employee_cost",
    "hourly_worker_cost",
    "repair_supply_cost",
    "depreciation_cost",
    "external_processing_cost",
    "electricity_cost",
    "social_insurance_cost",
    "rent_cost",
    "other_mfg"
  ]);
  const inventoryAndTaxAdjustment =
    productSalesCostOwn !== null && knownOwnCost !== null
      ? productSalesCostOwn - knownOwnCost
      : null;

  metrics.push(
    makeCalculatedMetric({
      metricKey: "inventory_tax_adjustment",
      sourceLabel: "calculated inventory usage and business tax adjustment",
      amountValue: inventoryAndTaxAdjustment,
      salesTotal,
      tagClass: "unknown"
    })
  );
}

function sumDiscretionaryCosts(metrics: MonthlyRawMetric[]) {
  const income = getMetricAmount(metrics, "other_operating_income");
  const expense = getMetricAmount(metrics, "other_operating_expense");

  if (income === null && expense === null) {
    return null;
  }

  return (expense ?? 0) - (income ?? 0);
}

function divideOrNull(numerator: number | null, denominator: number | null) {
  if (numerator === null || denominator === null || denominator === 0) {
    return null;
  }

  return numerator / denominator;
}

function buildMonthlyFact(
  monthKey: string,
  entityCode: EntityCode,
  sourceSheet: string,
  rawMetrics: MonthlyRawMetric[]
) {
  const salesTotal = getMetricAmount(rawMetrics, "sales_total");
  appendCalculatedMetrics(monthKey, rawMetrics, salesTotal);

  const grossProfit = getMetricAmount(rawMetrics, "gross_profit");
  const operatingProfit = getMetricAmount(rawMetrics, "profit_total");

  const variableCost = sumMetricAmounts(rawMetrics, [
    "raw_material_cost",
    "sub_material_cost",
    "semi_finished_cost",
    "repair_supply_variable",
    "electricity_variable",
    "product_sales_cost_outsourced",
    "traded_cost"
  ]);

  const semiFixedCost = sumMetricAmounts(rawMetrics, [
    "repair_supply_fixed",
    "electricity_fixed"
  ]);

  const coreFixedCost = sumMetricAmounts(rawMetrics, [
    "regular_employee_cost",
    "hourly_worker_cost",
    "depreciation_cost",
    "external_processing_cost",
    "social_insurance_cost",
    "plant_welfare",
    "rent_cost",
    "other_mfg",
    "sales_expense",
    "salary",
    "welfare",
    "office_expense",
    "entertainment_expense",
    "vehicle_expense",
    "bank_interest",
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
    entityCode,
    sourceSheet,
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
  const sheetTargets = findTargetSheets(workbook);
  const validation: ParserOutput["validation"] = [];
  const monthFacts: MonthlyFact[] = [];

  for (const target of sheetTargets) {
    const worksheet = workbook.Sheets[target.sheetName];
    if (!worksheet) {
      validation.push({
        severity: "warning",
        ruleCode: "sheet_missing",
        entityCode: target.entityCode,
        message: `${target.sheetName} was selected but not found in the workbook.`
      });
      continue;
    }

    const rows = XLSX.utils.sheet_to_json(worksheet, {
      header: 1,
      raw: true,
      defval: null
    }) as unknown[][];

    const parsedRows = buildParsedRows(rows);
    const rowIndex = indexRowsByLabel(parsedRows);
    const amountColumns = extractAmountColumns(rows, snapshot);

    const requiredLabels = [LABELS.salesTotal, LABELS.grossProfit, LABELS.profitTotal];
    const missingRequiredLabels = requiredLabels.filter(
      (label) => !getRowOccurrence(rowIndex, [label])
    );

    if (missingRequiredLabels.length > 0) {
      validation.push({
        severity: "error",
        ruleCode: "missing_required_rows",
        entityCode: target.entityCode,
        message: `${target.sheetName} is missing required rows: ${missingRequiredLabels.join(", ")}.`
      });
      continue;
    }

    for (const column of amountColumns) {
      const rawMetrics = buildRawMetricsForColumn(rowIndex, column.columnIndex);
      const fact = buildMonthlyFact(
        column.monthKey,
        target.entityCode,
        target.sheetName,
        rawMetrics
      );

      if (!fact.isAvailable) {
        validation.push({
          severity: "info",
          ruleCode: "placeholder_month_skipped",
          monthKey: column.monthKey,
          entityCode: target.entityCode,
          message: `${target.sheetName} ${column.headerLabel} is present but has no usable amount data.`
        });
        continue;
      }

      if (fact.salesTotal === null || fact.operatingProfit === null) {
        validation.push({
          severity: "warning",
          ruleCode: "missing_core_metric",
          monthKey: column.monthKey,
          entityCode: target.entityCode,
          message: `${target.sheetName} ${column.monthKey} is missing one or more core KPI values.`
        });
      }

      monthFacts.push(fact);
    }
  }

  if (monthFacts.length === 0) {
    throw new Error("Workbook did not yield any available month facts.");
  }

  return {
    workbook: {
      sourceFileName,
      snapshotYear: snapshot.snapshotYear,
      snapshotMonth: snapshot.snapshotMonth,
      parserVersion: "xlsx-v0.2",
      status: inferWorkbookStatus(validation)
    },
    monthFacts,
    validation
  };
}
