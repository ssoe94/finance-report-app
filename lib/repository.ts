import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { getDb } from "./db";
import { buildAlertsForFacts } from "./alerts";
import { Locale, localizeAlertDescription } from "./i18n";
import type {
  AlertResult,
  EntityCode,
  MonthlyFact,
  MonthlyRawMetric,
  ParserOutput,
  UploadHistoryItem
} from "./types";

function createId(prefix: string) {
  return `${prefix}_${crypto.randomUUID()}`;
}

function translateAlertDescription(ruleCode: string, description: string) {
  switch (ruleCode) {
    case "op_margin_non_positive":
      return "영업이익률이 0 이하로 떨어져 즉시 점검이 필요합니다。营业利润率降至 0 或以下，需要立即复盘。";
    case "profit_down_while_sales_flat":
      return "매출은 비슷한 수준인데 영업이익이 하락해 원가 구조 악화 가능성이 있습니다。销售额基本持平但营业利润下滑，提示成本结构可能恶化。";
    case "fixed_cost_ratio_up":
      return "고정비 부담이 전월 대비 상승했습니다。固定费用负担较上月上升。";
    default:
      return description;
  }
}

type PersistArgs = {
  fileHash: string;
  sourceFileName: string;
  sourcePath: string;
  parserVersion: string;
  parsed: ParserOutput;
};

export type CanonicalMonthlyFactRecord = {
  monthKey: string;
  entityCode: EntityCode;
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
  workbookId: string;
  sourceFileName: string;
  snapshotYear: number | null;
  snapshotMonth: number | null;
  parserVersion: string;
  status: "ready" | "warning" | "error";
};

export type ReportSnapshotRecord = {
  id: string;
  monthKey: string;
  entityCode: EntityCode;
  reportType: "executive_summary" | "detailed_report";
  inputHash: string;
  generatedAt: string;
  markdownBody: string | null;
  jsonPayload: string | null;
};

function upsertWorkbook(
  db: DatabaseSync,
  args: PersistArgs
): string {
  const id = createId("wb");
  const now = new Date().toISOString();
  const statement = db.prepare(`
    INSERT INTO source_workbooks (
      id, source_file_name, source_path, file_hash, snapshot_year, snapshot_month, uploaded_at, parser_version, status
    ) VALUES (
      @id, @source_file_name, @source_path, @file_hash, @snapshot_year, @snapshot_month, @uploaded_at, @parser_version, @status
    )
    ON CONFLICT(file_hash) DO UPDATE SET
      source_file_name = excluded.source_file_name,
      source_path = excluded.source_path,
      snapshot_year = excluded.snapshot_year,
      snapshot_month = excluded.snapshot_month,
      uploaded_at = excluded.uploaded_at,
      parser_version = excluded.parser_version,
      status = excluded.status
  `);

  statement.run({
    id,
    source_file_name: args.sourceFileName,
    source_path: args.sourcePath,
    file_hash: args.fileHash,
    snapshot_year: args.parsed.workbook.snapshotYear,
    snapshot_month: args.parsed.workbook.snapshotMonth,
    uploaded_at: now,
    parser_version: args.parserVersion,
    status: args.parsed.workbook.status
  });

  const row = db
    .prepare("SELECT id FROM source_workbooks WHERE file_hash = ?")
    .get(args.fileHash) as { id: string };

  return row.id;
}

function insertValidations(
  db: DatabaseSync,
  workbookId: string,
  validation: ParserOutput["validation"]
) {
  db.prepare("DELETE FROM validation_results WHERE workbook_id = ?").run(workbookId);

  const statement = db.prepare(`
    INSERT INTO validation_results (
      id, workbook_id, month_key, entity_code, severity, rule_code, message, created_at
    ) VALUES (
      @id, @workbook_id, @month_key, @entity_code, @severity, @rule_code, @message, @created_at
    )
  `);

  for (const item of validation) {
    statement.run({
      id: createId("validation"),
      workbook_id: workbookId,
      month_key: item.monthKey ?? null,
      entity_code: item.entityCode ?? null,
      severity: item.severity,
      rule_code: item.ruleCode,
      message: item.message,
      created_at: new Date().toISOString()
    });
  }
}

function clearWorkbookFacts(db: DatabaseSync, workbookId: string) {
  const factRows = db
    .prepare("SELECT id FROM monthly_facts WHERE workbook_id = ?")
    .all(workbookId) as Array<{ id: string }>;

  const deleteRawMetrics = db.prepare(
    "DELETE FROM monthly_raw_metrics WHERE month_fact_id = ?"
  );
  const deleteAlerts = db.prepare(
    "DELETE FROM alert_results WHERE month_fact_id = ?"
  );

  for (const row of factRows) {
    deleteRawMetrics.run(row.id);
    deleteAlerts.run(row.id);
  }

  db.prepare("DELETE FROM monthly_facts WHERE workbook_id = ?").run(workbookId);
}

function upsertMonthlyFact(
  db: DatabaseSync,
  workbookId: string,
  fact: MonthlyFact
): string {
  const now = new Date().toISOString();
  const id = createId("fact");
  const statement = db.prepare(`
    INSERT INTO monthly_facts (
      id, month_key, entity_code, workbook_id, source_sheet_id, currency, unit_basis,
      sales_total, gross_profit, variable_cost, fixed_cost, semi_fixed_cost, discretionary_cost,
      contribution_margin, contribution_margin_ratio, operating_profit, operating_margin,
      variable_cost_ratio, fixed_cost_ratio, bep_sales, safety_margin, is_available, created_at, updated_at
    ) VALUES (
      @id, @month_key, @entity_code, @workbook_id, NULL, 'RMB', 'yuan',
      @sales_total, @gross_profit, @variable_cost, @fixed_cost, @semi_fixed_cost, @discretionary_cost,
      @contribution_margin, @contribution_margin_ratio, @operating_profit, @operating_margin,
      @variable_cost_ratio, @fixed_cost_ratio, @bep_sales, @safety_margin, @is_available, @created_at, @updated_at
    )
    ON CONFLICT(month_key, entity_code) DO UPDATE SET
      workbook_id = excluded.workbook_id,
      sales_total = excluded.sales_total,
      gross_profit = excluded.gross_profit,
      variable_cost = excluded.variable_cost,
      fixed_cost = excluded.fixed_cost,
      semi_fixed_cost = excluded.semi_fixed_cost,
      discretionary_cost = excluded.discretionary_cost,
      contribution_margin = excluded.contribution_margin,
      contribution_margin_ratio = excluded.contribution_margin_ratio,
      operating_profit = excluded.operating_profit,
      operating_margin = excluded.operating_margin,
      variable_cost_ratio = excluded.variable_cost_ratio,
      fixed_cost_ratio = excluded.fixed_cost_ratio,
      bep_sales = excluded.bep_sales,
      safety_margin = excluded.safety_margin,
      is_available = excluded.is_available,
      updated_at = excluded.updated_at
  `);

  statement.run({
    id,
    month_key: fact.monthKey,
    entity_code: fact.entityCode,
    workbook_id: workbookId,
    sales_total: fact.salesTotal,
    gross_profit: fact.grossProfit,
    variable_cost: fact.variableCost,
    fixed_cost: fact.fixedCost,
    semi_fixed_cost: fact.semiFixedCost,
    discretionary_cost: fact.discretionaryCost,
    contribution_margin: fact.contributionMargin,
    contribution_margin_ratio: fact.contributionMarginRatio,
    operating_profit: fact.operatingProfit,
    operating_margin: fact.operatingMargin,
    variable_cost_ratio: fact.variableCostRatio,
    fixed_cost_ratio: fact.fixedCostRatio,
    bep_sales: fact.bepSales,
    safety_margin: fact.safetyMargin,
    is_available: fact.isAvailable ? 1 : 0,
    created_at: now,
    updated_at: now
  });

  const row = db
    .prepare(
      "SELECT id FROM monthly_facts WHERE month_key = ? AND entity_code = ?"
    )
    .get(fact.monthKey, fact.entityCode) as { id: string };

  db.prepare("DELETE FROM monthly_raw_metrics WHERE month_fact_id = ?").run(row.id);

  const rawStatement = db.prepare(`
    INSERT INTO monthly_raw_metrics (
      id, month_fact_id, metric_key, source_label, amount_value, ratio_value, tag_class
    ) VALUES (
      @id, @month_fact_id, @metric_key, @source_label, @amount_value, @ratio_value, @tag_class
    )
  `);

  for (const metric of fact.rawMetrics) {
    rawStatement.run({
      id: createId("raw"),
      month_fact_id: row.id,
      metric_key: metric.metricKey,
      source_label: metric.sourceLabel,
      amount_value: metric.amountValue,
      ratio_value: metric.ratioValue,
      tag_class: metric.tagClass
    });
  }

  return row.id;
}

function replaceAlerts(db: DatabaseSync, alerts: AlertResult[]) {
  db.prepare("DELETE FROM alert_results").run();

  const factLookup = db.prepare(
    "SELECT id FROM monthly_facts WHERE month_key = ? AND entity_code = ?"
  );
  const statement = db.prepare(`
    INSERT INTO alert_results (
      id, month_fact_id, priority, rule_code, metric_name, actual_value, baseline_value, delta_value, description
    ) VALUES (
      @id, @month_fact_id, @priority, @rule_code, @metric_name, @actual_value, @baseline_value, @delta_value, @description
    )
  `);

  for (const alert of alerts) {
    const factRow = factLookup.get(alert.monthKey, alert.entityCode) as
      | { id: string }
      | undefined;
    if (!factRow) {
      continue;
    }

    statement.run({
      id: createId("alert"),
      month_fact_id: factRow.id,
      priority: alert.priority,
      rule_code: alert.ruleCode,
      metric_name: alert.metricName,
      actual_value: alert.actualValue,
      baseline_value: alert.baselineValue,
      delta_value: alert.deltaValue,
      description: alert.description
    });
  }
}

function getAllAvailableFacts(db: DatabaseSync): MonthlyFact[] {
  const rows = db
    .prepare(
      `
      SELECT
        month_key AS monthKey,
        entity_code AS entityCode,
        sales_total AS salesTotal,
        gross_profit AS grossProfit,
        variable_cost AS variableCost,
        fixed_cost AS fixedCost,
        semi_fixed_cost AS semiFixedCost,
        discretionary_cost AS discretionaryCost,
        contribution_margin AS contributionMargin,
        contribution_margin_ratio AS contributionMarginRatio,
        operating_profit AS operatingProfit,
        operating_margin AS operatingMargin,
        variable_cost_ratio AS variableCostRatio,
        fixed_cost_ratio AS fixedCostRatio,
        bep_sales AS bepSales,
        safety_margin AS safetyMargin
      FROM monthly_facts
      WHERE is_available = 1
      ORDER BY entity_code ASC, month_key ASC
    `
    )
    .all() as Array<{
    monthKey: string;
    entityCode: MonthlyFact["entityCode"];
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
  }>;

  return rows.map((row) => ({
    ...row,
    sourceSheet: "primary_monthly_sheet",
    isAvailable: true,
    rawMetrics: []
  }));
}

function refreshSimilarMonthMatches(
  db: DatabaseSync,
  facts: MonthlyFact[],
  limit = 3
) {
  db.prepare("DELETE FROM similar_month_matches").run();

  const insertStatement = db.prepare(`
    INSERT INTO similar_month_matches (
      id, target_month_key, entity_code, match_month_key, rank_order, sales_gap_abs, sales_gap_pct, match_type
    ) VALUES (
      @id, @target_month_key, @entity_code, @match_month_key, @rank_order, @sales_gap_abs, @sales_gap_pct, @match_type
    )
  `);

  const candidates = facts.filter((fact) => fact.salesTotal !== null);

  for (const target of candidates) {
    const targetSales = target.salesTotal as number;
    const matches = candidates
      .filter(
        (candidate) =>
          candidate.entityCode === target.entityCode &&
          candidate.monthKey !== target.monthKey
      )
      .map((candidate) => {
        const candidateSales = candidate.salesTotal as number;
        const salesGapAbs = Math.abs(candidateSales - targetSales);
        const salesGapPct =
          targetSales === 0 ? null : (candidateSales - targetSales) / targetSales;

        return {
          candidate,
          salesGapAbs,
          salesGapPct
        };
      })
      .sort((left, right) => {
        if (left.salesGapAbs !== right.salesGapAbs) {
          return left.salesGapAbs - right.salesGapAbs;
        }

        return right.candidate.monthKey.localeCompare(left.candidate.monthKey);
      })
      .slice(0, limit);

    matches.forEach((match, index) => {
      insertStatement.run({
        id: createId("similar"),
        target_month_key: target.monthKey,
        entity_code: target.entityCode,
        match_month_key: match.candidate.monthKey,
        rank_order: index + 1,
        sales_gap_abs: match.salesGapAbs,
        sales_gap_pct: match.salesGapPct,
        match_type:
          match.salesGapPct !== null && Math.abs(match.salesGapPct) <= 0.05
            ? "tolerance"
            : "nearest"
      });
    });
  }
}

export function persistParserOutput(args: PersistArgs) {
  const db = getDb();
  const workbookId = upsertWorkbook(db, args);
  insertValidations(db, workbookId, args.parsed.validation);
  clearWorkbookFacts(db, workbookId);

  for (const fact of args.parsed.monthFacts) {
    upsertMonthlyFact(db, workbookId, fact);
  }

  const allFacts = getAllAvailableFacts(db);
  refreshSimilarMonthMatches(db, allFacts);
  replaceAlerts(db, buildAlertsForFacts(allFacts));
  return workbookId;
}

export function getAvailableMonths() {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        month_key AS monthKey,
        sales_total AS salesTotal,
        operating_profit AS operatingProfit,
        operating_margin AS operatingMargin,
        is_available AS isAvailable
      FROM monthly_facts
      WHERE entity_code = 'TOTAL' AND is_available = 1
      ORDER BY month_key DESC
    `
    )
    .all() as Array<{
    monthKey: string;
    salesTotal: number | null;
    operatingProfit: number | null;
    operatingMargin: number | null;
    isAvailable: number;
  }>;
}

export function getDashboardAlerts(limit = 5, locale: Locale = "ko") {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT
        mf.month_key AS monthKey,
        ar.priority AS priority,
        ar.rule_code AS ruleCode,
        ar.description AS description
      FROM alert_results ar
      JOIN monthly_facts mf ON mf.id = ar.month_fact_id
      WHERE mf.entity_code = 'TOTAL' AND mf.is_available = 1
      ORDER BY
        CASE ar.priority
          WHEN 'high' THEN 1
          WHEN 'medium' THEN 2
          ELSE 3
        END,
        mf.month_key DESC
      LIMIT ?
    `
    )
    .all(limit) as Array<{
    monthKey: string;
    priority: "high" | "medium" | "watch";
    ruleCode: string;
    description: string;
  }>;

  return rows.map((row) => ({
    monthKey: row.monthKey,
    priority: row.priority,
    description: localizeAlertDescription(locale, row.ruleCode, row.description)
  }));
}

export function getMonthlyFact(monthKey: string) {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT *
      FROM monthly_facts
      WHERE month_key = ? AND entity_code = 'TOTAL' AND is_available = 1
      LIMIT 1
    `
    )
    .get(monthKey) as
    | {
        month_key: string;
        sales_total: number | null;
        gross_profit: number | null;
        variable_cost: number | null;
        fixed_cost: number | null;
        semi_fixed_cost: number | null;
        discretionary_cost: number | null;
        contribution_margin: number | null;
        contribution_margin_ratio: number | null;
        operating_profit: number | null;
        operating_margin: number | null;
        variable_cost_ratio: number | null;
        fixed_cost_ratio: number | null;
        bep_sales: number | null;
        safety_margin: number | null;
      }
    | undefined;
}

export function getCanonicalMonthlyFact(
  monthKey: string,
  entityCode: EntityCode = "TOTAL"
) {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        mf.month_key AS monthKey,
        mf.entity_code AS entityCode,
        mf.sales_total AS salesTotal,
        mf.gross_profit AS grossProfit,
        mf.variable_cost AS variableCost,
        mf.fixed_cost AS fixedCost,
        mf.semi_fixed_cost AS semiFixedCost,
        mf.discretionary_cost AS discretionaryCost,
        mf.contribution_margin AS contributionMargin,
        mf.contribution_margin_ratio AS contributionMarginRatio,
        mf.operating_profit AS operatingProfit,
        mf.operating_margin AS operatingMargin,
        mf.variable_cost_ratio AS variableCostRatio,
        mf.fixed_cost_ratio AS fixedCostRatio,
        mf.bep_sales AS bepSales,
        mf.safety_margin AS safetyMargin,
        mf.is_available AS isAvailable,
        sw.id AS workbookId,
        sw.source_file_name AS sourceFileName,
        sw.snapshot_year AS snapshotYear,
        sw.snapshot_month AS snapshotMonth,
        sw.parser_version AS parserVersion,
        sw.status AS status
      FROM monthly_facts mf
      JOIN source_workbooks sw ON sw.id = mf.workbook_id
      WHERE mf.month_key = ?
        AND mf.entity_code = ?
        AND mf.is_available = 1
      LIMIT 1
    `
    )
    .get(monthKey, entityCode) as CanonicalMonthlyFactRecord | undefined;
}

export function getMonthlyAlerts(monthKey: string, locale: Locale = "ko") {
  const db = getDb();
  const rows = db
    .prepare(
      `
      SELECT ar.priority, ar.rule_code, ar.description, ar.actual_value, ar.baseline_value, ar.delta_value
      FROM alert_results ar
      JOIN monthly_facts mf ON mf.id = ar.month_fact_id
      WHERE mf.month_key = ? AND mf.entity_code = 'TOTAL'
      ORDER BY
        CASE ar.priority
          WHEN 'high' THEN 1
          WHEN 'medium' THEN 2
          ELSE 3
        END
    `
    )
    .all(monthKey) as Array<{
    priority: "high" | "medium" | "watch";
    rule_code: string;
    description: string;
    actual_value: number | null;
    baseline_value: number | null;
    delta_value: number | null;
  }>;

  return rows.map((row) => ({
    ...row,
    description: localizeAlertDescription(locale, row.rule_code, row.description)
  }));
}

export function getLatestReportSnapshot(
  monthKey: string,
  entityCode: EntityCode = "TOTAL",
  reportType?: ReportSnapshotRecord["reportType"]
) {
  const db = getDb();
  const query = reportType
    ? `
      SELECT
        id,
        month_key AS monthKey,
        entity_code AS entityCode,
        report_type AS reportType,
        input_hash AS inputHash,
        generated_at AS generatedAt,
        markdown_body AS markdownBody,
        json_payload AS jsonPayload
      FROM report_snapshots
      WHERE month_key = ?
        AND entity_code = ?
        AND report_type = ?
      ORDER BY generated_at DESC
      LIMIT 1
    `
    : `
      SELECT
        id,
        month_key AS monthKey,
        entity_code AS entityCode,
        report_type AS reportType,
        input_hash AS inputHash,
        generated_at AS generatedAt,
        markdown_body AS markdownBody,
        json_payload AS jsonPayload
      FROM report_snapshots
      WHERE month_key = ?
        AND entity_code = ?
      ORDER BY generated_at DESC
      LIMIT 1
    `;

  const statement = db.prepare(query);
  return (reportType
    ? statement.get(monthKey, entityCode, reportType)
    : statement.get(monthKey, entityCode)) as ReportSnapshotRecord | undefined;
}

export function createReportSnapshot(args: {
  monthKey: string;
  entityCode: EntityCode;
  reportType: ReportSnapshotRecord["reportType"];
  inputHash: string;
  markdownBody: string | null;
  jsonPayload: string | null;
}) {
  const db = getDb();
  const id = createId("snapshot");
  const generatedAt = new Date().toISOString();

  db.prepare(
    `
    INSERT INTO report_snapshots (
      id, month_key, entity_code, report_type, input_hash, markdown_body, json_payload, generated_at
    ) VALUES (
      @id, @month_key, @entity_code, @report_type, @input_hash, @markdown_body, @json_payload, @generated_at
    )
  `
  ).run({
    id,
    month_key: args.monthKey,
    entity_code: args.entityCode,
    report_type: args.reportType,
    input_hash: args.inputHash,
    markdown_body: args.markdownBody,
    json_payload: args.jsonPayload,
    generated_at: generatedAt
  });

  return getLatestReportSnapshot(
    args.monthKey,
    args.entityCode,
    args.reportType
  ) as ReportSnapshotRecord;
}

export function getMonthlyRawMetrics(
  monthKey: string,
  entityCode: EntityCode = "TOTAL"
) {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        mrm.metric_key AS metricKey,
        mrm.source_label AS sourceLabel,
        mrm.amount_value AS amountValue,
        mrm.ratio_value AS ratioValue,
        mrm.tag_class AS tagClass
      FROM monthly_raw_metrics mrm
      JOIN monthly_facts mf ON mf.id = mrm.month_fact_id
      WHERE mf.month_key = ?
        AND mf.entity_code = ?
        AND mf.is_available = 1
      ORDER BY mrm.metric_key ASC, mrm.source_label ASC
    `
    )
    .all(monthKey, entityCode) as MonthlyRawMetric[];
}

export type MonthlyFactByEntityRecord = CanonicalMonthlyFactRecord;

export type MonthlyRawMetricByEntityRecord = MonthlyRawMetric & {
  monthKey: string;
  entityCode: EntityCode;
  salesTotal: number | null;
};

export function getMonthlyFactsByEntity(monthKey: string): MonthlyFactByEntityRecord[] {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        mf.month_key AS monthKey,
        mf.entity_code AS entityCode,
        mf.sales_total AS salesTotal,
        mf.gross_profit AS grossProfit,
        mf.variable_cost AS variableCost,
        mf.fixed_cost AS fixedCost,
        mf.semi_fixed_cost AS semiFixedCost,
        mf.discretionary_cost AS discretionaryCost,
        mf.contribution_margin AS contributionMargin,
        mf.contribution_margin_ratio AS contributionMarginRatio,
        mf.operating_profit AS operatingProfit,
        mf.operating_margin AS operatingMargin,
        mf.variable_cost_ratio AS variableCostRatio,
        mf.fixed_cost_ratio AS fixedCostRatio,
        mf.bep_sales AS bepSales,
        mf.safety_margin AS safetyMargin,
        mf.is_available AS isAvailable,
        mf.workbook_id AS workbookId,
        sw.source_file_name AS sourceFileName,
        sw.snapshot_year AS snapshotYear,
        sw.snapshot_month AS snapshotMonth,
        sw.parser_version AS parserVersion,
        sw.status AS status
      FROM monthly_facts mf
      JOIN source_workbooks sw ON sw.id = mf.workbook_id
      WHERE mf.month_key = ?
        AND mf.is_available = 1
      ORDER BY
        CASE mf.entity_code
          WHEN 'TOTAL' THEN 0
          WHEN 'MNT' THEN 1
          WHEN 'NT' THEN 2
          WHEN 'ES' THEN 3
          WHEN 'HT' THEN 4
          WHEN 'PN' THEN 5
          ELSE 9
        END,
        mf.sales_total DESC
    `
    )
    .all(monthKey) as unknown as MonthlyFactByEntityRecord[];
}

export function getMonthlyRawMetricsByEntity(
  monthKey: string
): MonthlyRawMetricByEntityRecord[] {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        mf.month_key AS monthKey,
        mf.entity_code AS entityCode,
        mf.sales_total AS salesTotal,
        mrm.metric_key AS metricKey,
        mrm.source_label AS sourceLabel,
        mrm.amount_value AS amountValue,
        mrm.ratio_value AS ratioValue,
        mrm.tag_class AS tagClass
      FROM monthly_raw_metrics mrm
      JOIN monthly_facts mf ON mf.id = mrm.month_fact_id
      WHERE mf.month_key = ?
        AND mf.is_available = 1
      ORDER BY
        CASE mf.entity_code
          WHEN 'TOTAL' THEN 0
          WHEN 'MNT' THEN 1
          WHEN 'NT' THEN 2
          WHEN 'ES' THEN 3
          WHEN 'HT' THEN 4
          WHEN 'PN' THEN 5
          ELSE 9
        END,
        ABS(COALESCE(mrm.amount_value, 0)) DESC,
        mrm.metric_key ASC
    `
    )
    .all(monthKey) as MonthlyRawMetricByEntityRecord[];
}

export function getRecentUploadHistory(limit = 10): UploadHistoryItem[] {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        id,
        source_file_name AS sourceFileName,
        status,
        uploaded_at AS uploadedAt,
        parser_version AS parserVersion
      FROM source_workbooks
      ORDER BY uploaded_at DESC
      LIMIT ?
    `
    )
    .all(limit) as UploadHistoryItem[];
}

export function getSimilarMonths(
  monthKey: string,
  limit = 3,
  entityCode: EntityCode = "TOTAL"
) {
  const db = getDb();
  return db
    .prepare(
      `
      SELECT
        smm.match_month_key AS monthKey,
        smm.entity_code AS entityCode,
        smm.rank_order AS rankOrder,
        smm.sales_gap_abs AS salesGapAbs,
        smm.sales_gap_pct AS salesGapPct,
        smm.match_type AS matchType,
        mf.sales_total AS salesTotal,
        mf.operating_profit AS operatingProfit,
        mf.operating_margin AS operatingMargin,
        mf.variable_cost_ratio AS variableCostRatio,
        mf.fixed_cost_ratio AS fixedCostRatio
      FROM similar_month_matches smm
      JOIN monthly_facts mf
        ON mf.month_key = smm.match_month_key
       AND mf.entity_code = smm.entity_code
       AND mf.is_available = 1
      WHERE smm.target_month_key = ?
        AND smm.entity_code = ?
      ORDER BY smm.rank_order ASC
      LIMIT ?
    `
    )
    .all(monthKey, entityCode, limit) as Array<{
    monthKey: string;
    entityCode: EntityCode;
    rankOrder: number;
    salesGapAbs: number | null;
    salesGapPct: number | null;
    matchType: "tolerance" | "nearest";
    salesTotal: number | null;
    operatingProfit: number | null;
    operatingMargin: number | null;
    variableCostRatio: number | null;
    fixedCostRatio: number | null;
  }>;
}
