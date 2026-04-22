# PARSER_LABEL_AUDIT

## Purpose

This document records the label audit performed against the current source
workbooks to verify that parser mappings are stable enough for production
reporting.

Audited files:

- `reports/损益报告_202412.xlsx`
- `reports/损益报告_202512.xlsx`
- `reports/损益报告_202603.xlsx`

Audit date:

- `2026-04-20`

## Summary

Overall conclusion:

- most core finance labels are stable across 2024, 2025, and 2026
- several rows shift between 2024 and later files
- some labels appear more than once and therefore require positional
  disambiguation
- customer/entity sheets are present and must be parsed, not ignored

Resulting parser policy:

- primary mapping = label-first
- fallback mapping = row-number
- duplicate labels = text + positional context
- sheet mapping = parse all supported total/customer sheets

## Sheet Audit

Observed supported sheets:

- `损益分析(月）`: total company view
- `损益分析(MNT)`: LGE monitor
- `损益分析（洗王）`: LGE washing machine
- `损益分析（化学）`: LG Energy Solution
- `损益分析（汇通）`: 汇通

`损益报告_202412.xlsx` does not include `损益分析（汇通）`.
The parser should therefore skip `HT` for that workbook without failing.

## Stable Labels

The following labels were observed consistently in all audited workbooks:

- `销售总额`
- `销售毛利`
- `制造成本`
- `材料费`
- `原材料费`
- `副材料费`
- `半成品`
- `人工费`
- `正式员工`
- `小时工`
- `制造费用`
- `修理消耗费用`
- `折旧费`
- `外部加工费`
- `电费`
- `社会保险费`
- `租赁费`
- `销售费用`
- `管理，财务费用`
- `工资`
- `办公费`
- `业务招待费`
- `车费`
- `银行利息等`
- `销售利润`
- `其他业务收入/营业外收入`
- `其他业务支出/营业外支出`
- `利润总额`

## Row Drift Findings

The following labels move by one row in `202412` versus later files:

- `销售利润`
  - `202412`: row 44
  - `202512`: row 43
  - `202603`: row 43

- `利润总额`
  - `202412`: row 47
  - `202512`: row 46
  - `202603`: row 46

- `销售费用`
  - `202412`: row 35
  - `202512`: row 34
  - `202603`: row 34

- `管理，财务费用`
  - `202412`: row 36
  - `202512`: row 35
  - `202603`: row 35

This is why row-only parsing is no longer acceptable.

## Duplicate Label Findings

### `福利费`

Observed:

- `202412`: rows 32 and 38
- `202512`: row 37
- `202603`: row 37

Interpretation:

- earlier manufacturing-area occurrence maps to `plant_welfare`
- later SG&A-area occurrence maps to `welfare`

### `其他`

Observed:

- `202412`: rows 34 and 43
- `202512`: rows 33 and 42
- `202603`: rows 33 and 42

Interpretation:

- earlier manufacturing-area occurrence maps to `other_mfg`
- later SG&A-area occurrence maps to `other_sga`

## Profit Mapping Decision

The workbook contains both:

- `销售利润`
- `利润总额`

Current business decision:

- top-level `operating_profit` and `operating_margin` use `利润总额`
- `销售利润` remains available as raw metric `sales_profit`

Reason:

- the executive summary and KPI layer should use the broader total-profit basis
  selected by the business
- preserving both values keeps future reconciliation possible

## Cost Classification Decision

The current parser implements the following management classification:

- `小时工` is fixed manufacturing labor
- `外部加工费` is fixed manufacturing cost
- `修理消耗费用` is split at `100,000 RMB`
  - fixed/semi-fixed portion: first `100,000 RMB`
  - variable portion: excess above `100,000 RMB`
- `电费` is split by period
  - through `2025-12`: first `128,000 RMB` fixed/semi-fixed
  - from `2026-01`: first `80,000 RMB` fixed/semi-fixed
  - excess above threshold: variable
- SG&A rows are fixed cost for V1 analysis

The parser also adds `inventory_tax_adjustment`:

`产品销售成本（自产） - known production cost components`

This residual represents inventory usage and business tax adjustment when the
workbook does not provide them as separate explicit rows.

## Source Rows Not Promoted To Top-Level Facts

The following labels are extracted for auditability but are not promoted into
top-level monthly fact fields in V1:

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

## Next Review Trigger

This audit should be repeated when:

- a new year workbook template is introduced
- entity-level sheets are added to production parsing
- source labels are renamed
- parser version or alias logic changes
