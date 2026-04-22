# NORMALIZATION_PARSER_SPEC

## Purpose

This document defines the normalization parser that converts raw workbook data
from `reports/` into stable monthly finance records.

The parser is responsible for extraction, canonical mapping, classification,
validation, and persistence handoff.
Interpretation and narrative generation are handled later by the report layer
and LLM layer.

## Contract Boundaries

Responsibilities are split as follows:

- Code: extraction, normalization, classification, comparison inputs,
  calculations, validation, persistence
- LLM: interpretation, prioritization of commentary, executive wording,
  markdown/report generation

## Naming Convention

Use singular PascalCase for domain types and plural snake_case for DB tables.

Examples:

- `SourceWorkbookRecord` <-> `source_workbooks`
- `MonthlyFact` <-> `monthly_facts`
- `MonthlyRawMetric` <-> `monthly_raw_metrics`
- `ValidationResult` <-> `validation_results`

Parser output should use domain model naming, not raw table naming.

## Input

- Input folder: `reports/`
- Input file type: `.xlsx`
- Input workbook shape: snapshot workbook containing multiple month columns

## Output

Primary parser output objects:

1. `SourceWorkbookRecord`
2. `MonthlyFact[]`
3. `ValidationResult[]`

Optional intermediate output:

- `MonthlyRawMetric[]`
- sheet structure metadata
- month column resolution metadata

## Pipeline Stages

### 1. Discover workbooks

Collect workbook descriptors from the input folder.

Output:

- source filename
- resolved snapshot year/month
- file hash
- candidate workbook id

### 2. Extract workbook structure

Read workbook sheets and identify the preferred parsing sheet(s).

Collect:

- sheet name
- sheet role
- header rows
- first data row index
- candidate month columns

The parser must process all supported V1 sheets, not only the total sheet:

- `损益分析(月）` -> `TOTAL`
- `损益分析(MNT)` -> `MNT`
- `损益分析（洗王）` -> `NT`
- `损益分析（化学）` -> `ES`
- `损益分析（汇通）` -> `HT`

Missing entity sheets should create no facts for that entity, but should not
block parsing of other sheets.

### 3. Resolve month columns

Convert workbook month headers into canonical `month_key` values.

Rules:

- use amount columns only
- treat percent columns as reference-only
- support Q1 rollover such as `202603` workbook containing `2025-12`
- identify placeholder/future columns early

### 4. Extract raw rows

Extract source rows into a row-level structure before canonical mapping.

### 5. Map canonical metrics

Map source row labels into canonical metric keys using the alias dictionary.

Rule lock:

- label matching is primary
- row-number mapping is fallback only
- duplicate source labels must use positional disambiguation when necessary

Current audited duplicate-label cases:

- `福利费`:
  - manufacturing-area row -> `plant_welfare`
  - SG&A-area row -> `welfare`
- `其他`:
  - manufacturing-area row -> `other_mfg`
  - SG&A-area row -> `other_sga`

Current audited row-shift cases:

- `销售利润` is row 44 in `202412`, but row 43 in `202512` / `202603`
- `利润总额` is row 47 in `202412`, but row 46 in `202512` / `202603`

This confirms that hardcoded row-only parsing is unsafe for production use.

### 6. Classify raw metrics

Assign raw metric tags:

- `variable`
- `core_fixed`
- `semi_fixed`
- `discretionary`
- `unknown`

### 7. Build monthly facts

Generate `MonthlyFact` records keyed by:

- `month_key`
- `entity_code`

Derived metric rule lock:

- top-level `operatingProfit` is sourced from workbook label `利润总额`
- workbook label `销售利润` is preserved as `sales_profit` in raw metrics only
- `修理消耗费用` is split into `repair_supply_fixed` and
  `repair_supply_variable`
- `电费` is split into `electricity_fixed` and `electricity_variable`
- `产品销售成本（自产）` reconciliation residual is stored as
  `inventory_tax_adjustment`
- `fixed_cost = core_fixed + semi_fixed`
- `semi_fixed_cost = semi_fixed subtotal only`
- `core_fixed` remains available only in raw metric tags, not as a top-level
  monthly fact column

Cost classification rule lock:

- variable cost includes material rows plus variable portions of repair and
  electricity
- `小时工` is treated as fixed manufacturing labor
- `外部加工费` is treated as fixed manufacturing cost
- SG&A rows are treated as fixed cost for V1 management analysis
- original source rows remain in raw metrics even when derived split metrics are
  added

### 8. Validate

Validation categories:

- workbook structure errors
- missing key sales rows
- duplicate month/entity candidates
- placeholder/future month detection
- numeric parse issues
- label ambiguity detection for duplicated labels
- source-label audit drift versus known workbook patterns

Severity rule:

- `error`: hard failure, no canonical fact creation for that target
- `warning`: fact can be created, but needs attention
- `info`: non-blocking metadata, including unavailable placeholder month logs

### 9. Resolve canonical month authority

If the same `month_key + entity_code` exists in multiple snapshot workbooks,
select the canonical record using the latest snapshot workbook.

Order of authority:

1. latest `snapshot_year`
2. latest `snapshot_month`
3. latest upload timestamp for same snapshot

### 10. Persist

Persist normalized outputs into storage only after canonical selection rules are
applied.

## Recommended Module Layout

```text
src/
  lib/
    parser/
      discover.ts
      workbook.ts
      month-columns.ts
      rows.ts
      aliases.ts
      classify.ts
      derive.ts
      validate.ts
      canonicalize.ts
      persist.ts
      types.ts
```

## Example Domain Types

```ts
type MonthlyFact = {
  monthKey: string;
  entityCode: 'TOTAL' | 'MNT' | 'NT' | 'PN' | 'ES' | 'HT';
  sourceFile: string;
  sourceSheet: string;
  currency: 'RMB';
  unitBasis: 'yuan';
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
  rawMetrics: MonthlyRawMetric[];
};
```

## Cache And Versioning Notes

Parser-relevant version bumps should be treated as data-contract changes:

- parser version
- alias dictionary version
- metric classification logic version
- alert rule version
- source-label disambiguation logic version

When one of these changes, canonical facts or report snapshots may require
regeneration.
