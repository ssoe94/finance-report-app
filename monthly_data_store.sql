CREATE TABLE IF NOT EXISTS source_workbooks (
  id TEXT PRIMARY KEY,
  source_file_name TEXT NOT NULL,
  source_path TEXT,
  file_hash TEXT NOT NULL UNIQUE,
  snapshot_year INTEGER,
  snapshot_month INTEGER,
  uploaded_at TEXT NOT NULL,
  parser_version TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ready', 'warning', 'error'))
);

CREATE TABLE IF NOT EXISTS source_sheets (
  id TEXT PRIMARY KEY,
  workbook_id TEXT NOT NULL,
  sheet_name TEXT NOT NULL,
  sheet_role TEXT NOT NULL,
  entity_code TEXT CHECK (entity_code IN ('TOTAL', 'MNT', 'NT', 'PN', 'ES', 'HT')),
  FOREIGN KEY (workbook_id) REFERENCES source_workbooks(id)
);

CREATE TABLE IF NOT EXISTS monthly_facts (
  id TEXT PRIMARY KEY,
  month_key TEXT NOT NULL,
  entity_code TEXT NOT NULL CHECK (entity_code IN ('TOTAL', 'MNT', 'NT', 'PN', 'ES', 'HT')),
  workbook_id TEXT NOT NULL,
  source_sheet_id TEXT,
  currency TEXT NOT NULL DEFAULT 'RMB',
  unit_basis TEXT NOT NULL DEFAULT 'yuan',
  sales_total NUMERIC,
  gross_profit NUMERIC,
  variable_cost NUMERIC,
  fixed_cost NUMERIC,
  semi_fixed_cost NUMERIC,
  discretionary_cost NUMERIC,
  contribution_margin NUMERIC,
  contribution_margin_ratio NUMERIC,
  operating_profit NUMERIC,
  operating_margin NUMERIC,
  variable_cost_ratio NUMERIC,
  fixed_cost_ratio NUMERIC,
  bep_sales NUMERIC,
  safety_margin NUMERIC,
  is_available INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (workbook_id) REFERENCES source_workbooks(id),
  FOREIGN KEY (source_sheet_id) REFERENCES source_sheets(id),
  UNIQUE (month_key, entity_code)
);

CREATE TABLE IF NOT EXISTS monthly_raw_metrics (
  id TEXT PRIMARY KEY,
  month_fact_id TEXT NOT NULL,
  metric_key TEXT NOT NULL,
  source_label TEXT NOT NULL,
  amount_value NUMERIC,
  ratio_value NUMERIC,
  tag_class TEXT NOT NULL CHECK (tag_class IN ('variable', 'core_fixed', 'semi_fixed', 'discretionary', 'unknown')),
  FOREIGN KEY (month_fact_id) REFERENCES monthly_facts(id)
);

CREATE TABLE IF NOT EXISTS validation_results (
  id TEXT PRIMARY KEY,
  workbook_id TEXT NOT NULL,
  month_key TEXT,
  entity_code TEXT CHECK (entity_code IN ('TOTAL', 'MNT', 'NT', 'PN', 'ES', 'HT')),
  severity TEXT NOT NULL CHECK (severity IN ('error', 'warning', 'info')),
  rule_code TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (workbook_id) REFERENCES source_workbooks(id)
);

CREATE TABLE IF NOT EXISTS alert_results (
  id TEXT PRIMARY KEY,
  month_fact_id TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('high', 'medium', 'watch')),
  rule_code TEXT NOT NULL,
  metric_name TEXT NOT NULL,
  actual_value NUMERIC,
  baseline_value NUMERIC,
  delta_value NUMERIC,
  description TEXT NOT NULL,
  FOREIGN KEY (month_fact_id) REFERENCES monthly_facts(id)
);

CREATE TABLE IF NOT EXISTS similar_month_matches (
  id TEXT PRIMARY KEY,
  target_month_key TEXT NOT NULL,
  entity_code TEXT NOT NULL CHECK (entity_code IN ('TOTAL', 'MNT', 'NT', 'PN', 'ES', 'HT')),
  match_month_key TEXT NOT NULL,
  rank_order INTEGER NOT NULL,
  sales_gap_abs NUMERIC,
  sales_gap_pct NUMERIC,
  match_type TEXT NOT NULL CHECK (match_type IN ('tolerance', 'nearest')),
  UNIQUE (target_month_key, entity_code, match_month_key)
);

CREATE TABLE IF NOT EXISTS report_snapshots (
  id TEXT PRIMARY KEY,
  month_key TEXT NOT NULL,
  entity_code TEXT NOT NULL CHECK (entity_code IN ('TOTAL', 'MNT', 'NT', 'PN', 'ES', 'HT')),
  report_type TEXT NOT NULL CHECK (report_type IN ('executive_summary', 'detailed_report')),
  input_hash TEXT NOT NULL,
  markdown_body TEXT,
  json_payload TEXT,
  generated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_monthly_facts_month_entity
  ON monthly_facts (month_key, entity_code);

CREATE INDEX IF NOT EXISTS idx_monthly_facts_entity_month
  ON monthly_facts (entity_code, month_key);

CREATE INDEX IF NOT EXISTS idx_alert_results_fact_priority
  ON alert_results (month_fact_id, priority);

CREATE INDEX IF NOT EXISTS idx_similar_month_matches_target_rank
  ON similar_month_matches (target_month_key, entity_code, rank_order);

CREATE INDEX IF NOT EXISTS idx_report_snapshots_month_type
  ON report_snapshots (month_key, report_type);

CREATE VIEW IF NOT EXISTS vw_monthly_summary AS
SELECT
  mf.month_key,
  mf.entity_code,
  mf.sales_total,
  mf.operating_profit,
  mf.operating_margin,
  mf.is_available,
  COALESCE(alert_counts.alert_count, 0) AS alert_count,
  sw.id AS workbook_id,
  sw.source_file_name,
  sw.snapshot_year,
  sw.snapshot_month,
  sw.status AS workbook_status
FROM monthly_facts mf
LEFT JOIN (
  SELECT
    ar.month_fact_id,
    COUNT(*) AS alert_count
  FROM alert_results ar
  GROUP BY ar.month_fact_id
) alert_counts
  ON alert_counts.month_fact_id = mf.id
LEFT JOIN source_workbooks sw
  ON sw.id = mf.workbook_id;

CREATE VIEW IF NOT EXISTS vw_monthly_report_context AS
SELECT
  mf.id AS month_fact_id,
  mf.month_key,
  mf.entity_code,
  mf.sales_total,
  mf.gross_profit,
  mf.variable_cost,
  mf.fixed_cost,
  mf.semi_fixed_cost,
  mf.discretionary_cost,
  mf.contribution_margin,
  mf.contribution_margin_ratio,
  mf.operating_profit,
  mf.operating_margin,
  mf.variable_cost_ratio,
  mf.fixed_cost_ratio,
  mf.bep_sales,
  mf.safety_margin,
  mf.is_available,
  sw.id AS workbook_id,
  sw.source_file_name,
  sw.snapshot_year,
  sw.snapshot_month,
  sw.status AS workbook_status,
  COALESCE(alert_counts.alert_count, 0) AS alert_count,
  latest_snapshot.id AS latest_snapshot_id,
  latest_snapshot.generated_at AS latest_snapshot_generated_at
FROM monthly_facts mf
LEFT JOIN source_workbooks sw
  ON sw.id = mf.workbook_id
LEFT JOIN (
  SELECT
    ar.month_fact_id,
    COUNT(*) AS alert_count
  FROM alert_results ar
  GROUP BY ar.month_fact_id
) alert_counts
  ON alert_counts.month_fact_id = mf.id
LEFT JOIN report_snapshots latest_snapshot
  ON latest_snapshot.id = (
    SELECT rs.id
    FROM report_snapshots rs
    WHERE rs.month_key = mf.month_key
      AND rs.entity_code = mf.entity_code
    ORDER BY rs.generated_at DESC
    LIMIT 1
  );
