# MONTHLY_DATA_STORE_SCHEMA

## Purpose

This document defines the normalized storage schema for workbook metadata,
monthly facts, raw metrics, validation logs, alert results, similar-month
matches, and cached report outputs.

The companion SQL definition is `monthly_data_store.sql`, and both documents
must stay aligned.

## Storage Principles

- Preserve source workbook metadata separately from normalized monthly facts
- Keep row-level raw metrics separate from top-level derived facts
- Store rule outputs such as alerts and similar-month matches separately
- Cache generated report outputs separately from calculated finance facts
- Make canonical month authority explicit and auditable

## Naming Rule

- Domain type: singular PascalCase
- Database table: plural snake_case

Examples:

- `MonthlyFact` -> `monthly_facts`
- `ValidationResult` -> `validation_results`

## Canonical Authority Rule

`monthly_facts` contains canonical records only.
If multiple snapshot workbooks contain the same `month_key + entity_code`, the
canonical record must come from the latest snapshot workbook.

That authority decision is made before persistence into the canonical fact view
used by reporting APIs.

## Tables

### `source_workbooks`

Stores workbook-level upload metadata.

Key fields:

- source filename
- source path
- file hash
- snapshot year/month
- parser version
- ingestion status

### `source_sheets`

Stores workbook sheet metadata.

Notes:

- `entity_code` is constrained to supported entity values
- `sheet_role` distinguishes total/entity/other sheet types

### `monthly_facts`

Stores canonical monthly fact records.

Unique key:

- `month_key + entity_code`

Important definition lock:

- `fixed_cost` = `core_fixed + semi_fixed`
- `semi_fixed_cost` = semi-fixed subtotal only
- standalone `core_fixed` is not stored as a top-level monthly fact column

Recommended entity constraint:

- `TOTAL`, `MNT`, `NT`, `PN`, `ES`, `HT`

### `monthly_raw_metrics`

Stores account-level normalized metrics for each canonical fact.

Important notes:

- raw metrics keep source label traceability
- `tag_class` is constrained to `variable`, `core_fixed`, `semi_fixed`,
  `discretionary`, `unknown`

### `validation_results`

Stores parser validation results and ingestion diagnostics.

Severity values:

- `error`
- `warning`
- `info`

### `alert_results`

Stores rule-based alert outputs linked to canonical monthly facts.

Priority values:

- `high`
- `medium`
- `watch`

### `similar_month_matches`

Stores similar-month comparison cache.

Important design lock:

- include `entity_code`
- do not key only by month pair
- V1 compares within the same entity, so one `entity_code` column is enough

Recommended uniqueness:

- `target_month_key + entity_code + match_month_key`

### `report_snapshots`

Stores generated report outputs.

Required fields:

- `month_key`
- `entity_code`
- `report_type`
- `input_hash`
- generated content payloads

Allowed `report_type` values:

- `executive_summary`
- `detailed_report`

## Views

### `vw_monthly_summary`

Purpose:

- dashboard calendar and summary-card reads

Suggested columns:

- month_key
- entity_code
- sales_total
- operating_profit
- operating_margin
- is_available
- alert_count
- workbook metadata

### `vw_monthly_report_context`

Purpose:

- one-query monthly report context for backend composition

Suggested columns:

- monthly fact fields
- alert count
- source workbook metadata
- latest report snapshot metadata

## Indexes

Minimum recommended indexes:

- `monthly_facts(month_key, entity_code)`
- `monthly_facts(entity_code, month_key)`
- `alert_results(month_fact_id, priority)`
- `similar_month_matches(target_month_key, entity_code, rank_order)`
- `report_snapshots(month_key, report_type)`

## Report Cache Invalidation

`report_snapshots.input_hash` should be derived from all inputs that can change
report meaning, including:

- canonical monthly fact values
- source workbook authority selection
- alias dictionary version
- parser version
- alert rule version
- report specification version
- prompt template version

If any of these change, the cached snapshot is considered stale.

## SQL Alignment Checklist

The SQL file must stay aligned with this document on at least:

- entity constraints
- report type constraints
- similar-month entity keying
- view definitions
- top-level field definitions

Reference SQL:

- [monthly_data_store.sql](D:\dev\finance_report\monthly_data_store.sql)
