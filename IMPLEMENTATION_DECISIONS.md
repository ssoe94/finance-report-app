# IMPLEMENTATION_DECISIONS

## 2026-04-20 - LLM Executive Summary Deferred

- Decision:
  LLM-based executive summary generation will be implemented only after the
  dedicated LLM server and provider configuration are ready.

- Current state:
  - `POST /api/reports/[month]/generate` remains the active deterministic
    summary generation path.
  - `POST /api/reports/[month]/generate-llm` is reserved as the future LLM
    generation endpoint and currently returns a deferred response.

- Reason:
  - The current local/runtime environment is enough for deterministic
    calculation, snapshotting, and API delivery.
  - LLM generation requires a separate server-side integration decision:
    provider, authentication, timeout/retry policy, prompt logging, and cost
    control.

- Implementation rule until server setup:
  - Keep all KPI calculation, alerting, peer-month comparison, and summary
    structure in code.
  - Treat the LLM layer as an optional narrative enhancement, not as the source
    of truth for numbers.

- Next activation condition:
  - Enable real LLM execution only after the server endpoint, secret handling,
    and provider contract are finalized.

## 2026-04-20 - Parser Switched To Label-First Mapping

- Decision:
  Monthly workbook parsing now treats source row labels as the primary mapping
  key, with row-number mapping used only as a fallback.

- Reason:
  - Workbook layout is not perfectly stable across years.
  - Audit confirmed that `202412` shifts several key rows by `+1` versus
    `202512` / `202603`.
  - `销售利润` and `利润总额` cannot be trusted by row index alone.

- Business rule lock:
  - Top-level `operating_profit` / `operating_margin` use `利润总额`.
  - `销售利润` is preserved separately as raw metric `sales_profit`.

- Duplicate-label handling:
  - `福利费` uses row position to separate manufacturing welfare from SG&A
    welfare.
  - `其他` uses row position to separate manufacturing other cost from SG&A
    other cost.

- Operational consequence:
  - Any workbook reparsed under parser version `powershell-v0.3` supersedes
    older row-based parsing outputs.

## 2026-04-22 - Customer Sheets And Cost Classification

- Decision:
  The parser must ingest supported customer/entity sheets in addition to the
  company total sheet.

- Sheet/entity mapping:
  - `损益分析(月）` -> `TOTAL`
  - `损益分析(MNT)` -> `MNT`
  - `损益分析（洗王）` -> `NT`
  - `损益分析（化学）` -> `ES`
  - `损益分析（汇通）` -> `HT`

- Cost classification updates:
  - `小时工` is fixed manufacturing labor.
  - `外部加工费` is fixed manufacturing cost.
  - `修理消耗费用` is split into fixed/semi-fixed and variable portions at
    `100,000 RMB`.
  - `电费` is split at `128,000 RMB` through `2025-12` and `80,000 RMB` from
    `2026-01`.
  - SG&A rows are fixed cost in V1 management analysis.

- Reconciliation rule:
  - `inventory_tax_adjustment` is calculated as the residual between
    `产品销售成本（自产）` and the known production cost components.

- Parser version:
  - TS workbook parser version is now `xlsx-v0.2`.
