# DATA_CONTRACT

## Purpose

This document defines the stable input contract for monthly P&L workbooks.
It is the canonical source for file naming, month resolution, sheet priority,
metric meaning, unit handling, alias handling, and snapshot authority.

## Naming Convention

Observed source files currently follow a snapshot workbook pattern:

- `损益报告_202412.xlsx`
- `损益报告_202512.xlsx`
- `损益报告_202603.xlsx`

Recommended normalized naming for future uploads:

- `PL_YYYY_MM.xlsx`

Regardless of filename style, the system resolves a canonical `month_key` in the
format `YYYY-MM`.

## Snapshot Workbook Rule

One workbook can contain multiple months.
This means the source model is not `1 file = 1 month`.
It is `1 file = 1 snapshot workbook containing multiple monthly columns`.

Example:

- `损益报告_202603.xlsx` may contain `2025-12`, `2026-01`, `2026-02`, `2026-03`

## Canonical Month Authority

The same `month_key` can appear in multiple snapshot workbooks.
When that happens, the canonical monthly fact is determined by the latest
snapshot workbook.

Authority rule:

1. Higher `snapshot_year` wins.
2. If `snapshot_year` is equal, higher `snapshot_month` wins.
3. If the same workbook is re-uploaded, `file_hash` is used for duplicate
   detection and upsert.
4. The selected canonical fact remains unique at `month_key + entity_code`.

This rule must be used consistently by parser, database upsert logic, report
queries, and report cache invalidation.

## Sheet Priority

Preferred parsing order:

1. Total sheet
2. Alternate total sheet name
3. Explicit `Total` sheet
4. Entity sheets

Current parser must ingest both the total/company-level sheet and supported
entity/customer sheets.

Supported sheet/entity mapping:

- `损益分析(月）` -> `TOTAL`
- `损益分析(MNT)` -> `MNT` / LGE monitor
- `损益分析（洗王）` -> `NT` / LGE washing machine
- `损益分析（化学）` -> `ES` / LG Energy Solution
- `损益分析（汇通）` -> `HT` / 汇通

If a supported entity sheet is absent in an older workbook, the parser should
skip that entity without failing the whole workbook.

## Month Resolution

Canonical month identifier:

- `month_key = YYYY-MM`

Observed workbook pattern:

- Row 4: month header
- Row 5: sub-header such as amount / percent
- Row 6 onward: account rows

Resolution rules:

- Only amount columns are used for fact generation.
- Percent columns are reference-only and must not be treated as standalone
  monetary facts.
- In Q1 snapshot workbooks, a leading `12月` before `1月/2月/3月` is interpreted
  as the previous year.

Example:

- Snapshot workbook: `202603`
- Header columns: `12月`, `1月`, `2月`, `3月`
- Resolved months: `2025-12`, `2026-01`, `2026-02`, `2026-03`

## Placeholder And Future Month Handling

A month column is not calendar-available when any of the following is true:

- `sales_total` is zero
- all primary amount fields are empty or zero
- the column is a future placeholder

Unavailable months may still produce validation logs, but they must not become
calendar-selectable monthly facts.

## Canonical Domain Model

Domain model names are singular PascalCase.
Database tables are plural snake_case.

Examples:

- Domain model: `MonthlyFact`
- Database table: `monthly_facts`
- Domain model: `ValidationResult`
- Database table: `validation_results`

This naming rule should be used in parser output, repository code, API DTOs,
and prompts.

## Entity Contract

Supported entity codes for V1:

- `TOTAL`
- `MNT`
- `NT`
- `PN`
- `ES`
- `HT`

V1 reporting is anchored on `TOTAL`, but the contract keeps entity expansion
open.

Current business labels:

- `TOTAL`: company total
- `MNT`: LGE monitor
- `NT`: LGE washing machine (`损益分析（洗王）`)
- `ES`: LG Energy Solution (`损益分析（化学）`)
- `HT`: 汇通
- `PN`: reserved

## Metric Definitions

Core output metrics:

- `sales_total`
- `gross_profit`
- `variable_cost`
- `fixed_cost`
- `semi_fixed_cost`
- `discretionary_cost`
- `contribution_margin`
- `contribution_margin_ratio`
- `operating_profit`
- `operating_margin`
- `variable_cost_ratio`
- `fixed_cost_ratio`
- `bep_sales`
- `safety_margin`

Important definition lock:

- top-level `operating_profit` and `operating_margin` are computed from the
  workbook row labeled `利润总额`
- workbook row `销售利润` is preserved separately as the raw metric
  `sales_profit`
- `产品销售成本（自产）` is preserved as raw metric
  `product_sales_cost_own`; the parser also calculates
  `inventory_tax_adjustment` as the residual between this row and the sum of
  known production cost components
- `fixed_cost` is always `core_fixed + semi_fixed`
- `semi_fixed_cost` stores only the semi-fixed subtotal
- `core_fixed` is not stored as a standalone top-level fact column in
  `monthly_facts`
- `core_fixed` remains available only through raw metric tags

This rule prevents ambiguity between analysis logic and storage schema.

## Cost Classification Contract

Raw source rows and derived split rows must be classified as follows:

- `原材料费`: variable manufacturing cost
- `副材料费`: variable manufacturing cost
- `半成品`: variable manufacturing cost
- `正式员工`: fixed manufacturing labor
- `小时工`: fixed manufacturing labor
- `修理消耗费用`: semi-variable manufacturing cost
  - first `100,000 RMB` is fixed/semi-fixed
  - excess above `100,000 RMB` is variable
- `折旧费`: fixed manufacturing cost
- `外部加工费`: fixed manufacturing cost
- `电费`: semi-variable manufacturing cost
  - through `2025-12`: first `128,000 RMB` is fixed/semi-fixed
  - from `2026-01`: first `80,000 RMB` is fixed/semi-fixed
  - excess above the threshold is variable
- `社会保险费`: fixed manufacturing cost
- `租赁费`: fixed manufacturing cost
- manufacturing-area `其他`: fixed manufacturing cost
- `销售费用`: fixed SG&A cost
- `工资`: fixed SG&A cost
- SG&A `福利费`: fixed SG&A cost
- `办公费`: fixed SG&A cost
- `业务招待费`: fixed SG&A cost
- `车费`: fixed SG&A cost
- `银行利息等`: fixed SG&A cost
- SG&A `其他`: fixed SG&A cost

Derived parser metrics:

- `repair_supply_fixed`
- `repair_supply_variable`
- `electricity_fixed`
- `electricity_variable`
- `inventory_tax_adjustment`

The original source rows such as `修理消耗费用` and `电费` must remain preserved
as raw metrics even when split metrics are generated for analysis.

## Audited Source Label Findings

The current contract has been checked against:

- `损益报告_202412.xlsx`
- `损益报告_202512.xlsx`
- `损益报告_202603.xlsx`

Audit result:

- most core labels are stable across all audited workbooks
- several rows move by `+1` in the 2024 workbook versus 2025/2026
- parser logic must therefore be label-first, not row-first

Observed row-shift examples:

- `销售利润`: row 44 in `202412`, row 43 in `202512` and `202603`
- `利润总额`: row 47 in `202412`, row 46 in `202512` and `202603`
- `销售费用`: row 35 in `202412`, row 34 in `202512` and `202603`
- `管理，财务费用`: row 36 in `202412`, row 35 in `202512` and `202603`

Observed duplicate-label cases that require positional disambiguation:

- `福利费`
  - manufacturing-area row in `202412` should map to `plant_welfare`
  - SG&A-area row should map to `welfare`
- `其他`
  - manufacturing-area row should map to `other_mfg`
  - SG&A-area row should map to `other_sga`

Observed labels that are extracted but not promoted to top-level monthly facts:

- `产品销售额（自产）`
- `产品销售成本（自产）`
- `产品销售毛利（自产）`
- `产品销售额（外发）`
- `产品销售成本（外发）`
- `产品销售毛利（外发）`
- `商品销售额（二级）`
- `商品销售成本（二级）`
- `商品销售毛利（二级）`
- `生产金额`

These remain source-structure rows for auditability, but V1 reporting does not
promote them into top-level API metrics.

## Raw Metric Tag Contract

Allowed raw metric tags:

- `variable`
- `core_fixed`
- `semi_fixed`
- `discretionary`
- `unknown`

Raw metrics preserve account-level classification.
Aggregated monthly facts store derived totals.

## Unit And Currency Contract

- Base currency: `RMB`
- Base storage unit: `yuan`
- Storage must not silently convert source units into thousand / ten-thousand /
  million units
- UI formatting can compress numbers for display, but database and APIs use base
  unit values

## Missing Value Rules

Treat the following as null-like source values:

- empty string
- `-`
- `#DIV/0!`

Handling rules:

- amount fields may normalize to `0` only when the workbook structure indicates
  an explicit zero
- ratio fields should remain `null` if they are missing or invalid
- unavailable/future placeholder months remain out of calendar selection

## Alias Rule

Different source labels can map to the same canonical metric.
The alias dictionary must be versioned and centrally managed.

Examples:

- sales aliases map to `sales_total`
- `利润总额` maps to top-level `operating_profit`
- `销售利润` maps to raw metric `sales_profit`
- SG&A aliases map to selling/admin-related canonical keys
- duplicate labels such as `福利费` and `其他` must use row-position
  disambiguation in addition to text alias matching

Alias updates are contract-changing events and must trigger downstream cache
review.

## Validation Minimums

The parser must validate at least:

- required workbook/sheet presence
- at least one valid amount month column
- numeric readability of key sales rows
- duplicate `month_key + entity_code` detection before canonical selection
- unavailable placeholder month detection

## Report Cache Impact

Any change to one of the following can invalidate generated report snapshots:

- canonical month authority result
- alias dictionary version
- parser version
- alert rule version
- report prompt/template version

This invalidation policy must be reflected in `report_snapshots.input_hash`.
