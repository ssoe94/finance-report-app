# API_RESPONSE_CONTRACT

## Purpose

This document fixes the JSON response shapes for the core APIs used by the
frontend, report generation flow, mock data, and fixture validation.

The goal is to keep these three artifacts aligned at all times:

- `API_RESPONSE_CONTRACT.md`
- `lib/contracts/api.ts`
- `docs/api/examples/*.json`

## Global Conventions

- all JSON keys use `camelCase`
- `monthKey` always uses `YYYY-MM`
- amounts are returned in base unit `RMB yuan`
- ratios are returned as decimals, not formatted percent strings
- response amounts are rounded to 2 decimal places
- response ratios stay as decimals and are rounded to 4 decimal places
- nullable values must remain explicit `null`
- route handlers must not invent ad-hoc response shapes
- contract shapes are owned by `lib/contracts/api.ts`

## Shared Error Response

Type: `ApiErrorResponse`

```json
{
  "message": "Invalid month parameter. Expected YYYY-MM."
}
```

Required fields:

- `message`

Optional fields:

- none

Nullable fields:

- none

## `GET /api/months`

Purpose:

- return month cards for the month picker and dashboard availability list

Contract type:

- `MonthsApiResponse`

Primary fixture:

- `docs/api/examples/months.success.json`

```json
{
  "months": [
    {
      "monthKey": "2026-03",
      "available": true,
      "hasAlert": true,
      "salesTotal": 5063538.63,
      "operatingProfit": -163871.76,
      "operatingMargin": -0.0324
    }
  ]
}
```

Required top-level fields:

- `months`

Optional top-level fields:

- none

Nullable fields:

- `salesTotal`
- `operatingProfit`
- `operatingMargin`

Nullable field rules:

- summary metrics remain `null` when the month exists in upload history but the
  canonical fact is not yet usable

## `GET /api/reports/[month]`

Purpose:

- return the canonical monthly report payload for one selected month

Contract type:

- `ReportApiResponse`

Primary fixtures:

- `docs/api/examples/reports-2026-03.success.json`
- `docs/api/examples/reports-invalid-month.400.json`
- `docs/api/examples/reports-not-found.404.json`

```json
{
  "monthKey": "2026-03",
  "entityCode": "TOTAL",
  "status": "ready",
  "available": true,
  "snapshot": {
    "workbookId": "wb_202603_total",
    "sourceFileName": "损益报告_202603.xlsx",
    "snapshotYear": 2026,
    "snapshotMonth": 3,
    "parserVersion": "powershell-v0.2"
  },
  "fact": {
    "salesTotal": 5063538.63,
    "grossProfit": 434878.05,
    "variableCost": 2671939.6,
    "fixedCost": 3409770.71,
    "semiFixedCost": 2487292.74,
    "discretionaryCost": -17654.26,
    "contributionMargin": 2391599.03,
    "contributionMarginRatio": 0.4723,
    "operatingProfit": -163871.76,
    "operatingMargin": -0.0324,
    "variableCostRatio": 0.5277,
    "fixedCostRatio": 0.6734,
    "bepSales": 7219230.94,
    "safetyMargin": -0.4257
  },
  "previousMonthFact": {
    "monthKey": "2026-02",
    "entityCode": "TOTAL",
    "salesTotal": 3855056.31,
    "grossProfit": 7638.39,
    "variableCost": 2231549.22,
    "fixedCost": 3095355.45,
    "semiFixedCost": 2149987.69,
    "discretionaryCost": -110232.78,
    "contributionMargin": 1623507.09,
    "contributionMarginRatio": 0.4211,
    "operatingProfit": -602139.91,
    "operatingMargin": -0.1562,
    "variableCostRatio": 0.5789,
    "fixedCostRatio": 0.8029,
    "bepSales": 7349995.35,
    "safetyMargin": -0.9066
  },
  "sameMonthLastYearFact": null,
  "mom": {
    "baseMonthKey": "2026-02",
    "baseFact": {
      "monthKey": "2026-02",
      "entityCode": "TOTAL",
      "salesTotal": 3855056.31,
      "grossProfit": 7638.39,
      "variableCost": 2231549.22,
      "fixedCost": 3095355.45,
      "semiFixedCost": 2149987.69,
      "discretionaryCost": -110232.78,
      "contributionMargin": 1623507.09,
      "contributionMarginRatio": 0.4211,
      "operatingProfit": -602139.91,
      "operatingMargin": -0.1562,
      "variableCostRatio": 0.5789,
      "fixedCostRatio": 0.8029,
      "bepSales": 7349995.35,
      "safetyMargin": -0.9066
    },
    "salesDelta": 1208482.32,
    "salesDeltaRatio": 0.3135,
    "operatingProfitDelta": 438268.15,
    "operatingMarginDelta": 0.1238
  },
  "yoy": {
    "baseMonthKey": null,
    "baseFact": null,
    "salesDelta": null,
    "salesDeltaRatio": null,
    "operatingProfitDelta": null,
    "operatingMarginDelta": null
  },
  "alerts": [
    {
      "priority": "high",
      "ruleCode": "op_margin_non_positive",
      "description": "Operating margin fell to zero or below and needs immediate review.",
      "actualValue": -0.0324,
      "baselineValue": 0,
      "deltaValue": -0.0324
    }
  ],
  "similarMonths": [
    {
      "monthKey": "2025-12",
      "entityCode": "TOTAL",
      "rankOrder": 1,
      "matchType": "tolerance",
      "salesGapAbs": 78074.37,
      "salesGapPct": 0.0154,
      "salesTotal": 5141613,
      "operatingProfit": 121060.35,
      "operatingMargin": 0.0235,
      "variableCostRatio": 0.5544,
      "fixedCostRatio": 0.6664
    }
  ],
  "reportSnapshot": null
}
```

Error response examples:

400 invalid month:

```json
{
  "message": "Invalid month parameter. Expected YYYY-MM."
}
```

404 month not found:

```json
{
  "message": "Report not found for 2024-01"
}
```

Required top-level fields:

- `monthKey`
- `entityCode`
- `status`
- `available`
- `snapshot`
- `fact`
- `previousMonthFact`
- `sameMonthLastYearFact`
- `mom`
- `yoy`
- `alerts`
- `similarMonths`
- `reportSnapshot`

Optional top-level fields:

- none

Nullable fields:

- `previousMonthFact`
- `sameMonthLastYearFact`
- `reportSnapshot`
- `mom.baseMonthKey`
- `mom.baseFact`
- `mom.salesDelta`
- `mom.salesDeltaRatio`
- `mom.operatingProfitDelta`
- `mom.operatingMarginDelta`
- `yoy.baseMonthKey`
- `yoy.baseFact`
- `yoy.salesDelta`
- `yoy.salesDeltaRatio`
- `yoy.operatingProfitDelta`
- `yoy.operatingMarginDelta`
- any metric inside `fact`, `previousMonthFact`, `sameMonthLastYearFact`

Nullable field rules:

- `previousMonthFact` is `null` when the prior month is not available
- `sameMonthLastYearFact` is `null` when the prior-year same month is not available
- `reportSnapshot` is `null` when no generated report cache exists yet
- `mom.baseMonthKey` and `yoy.baseMonthKey` are `null` when `baseFact` is `null`
- delta values inside `mom` and `yoy` are `null` when a valid comparison base does not exist

## `GET /api/compare/[month]`

Purpose:

- return the selected month, top similar months, and raw metric deltas used by
  the compare analysis page

Contract type:

- `CompareApiResponse`

Primary fixtures:

- `docs/api/examples/compare-2026-03.success.json`
- `docs/api/examples/compare-invalid-month.400.json`
- `docs/api/examples/compare-not-found.404.json`

```json
{
  "monthKey": "2026-03",
  "entityCode": "TOTAL",
  "target": {
    "salesTotal": 5063538.63,
    "operatingProfit": -163871.76,
    "operatingMargin": -0.0324,
    "variableCostRatio": 0.5277,
    "fixedCostRatio": 0.6734
  },
  "matches": [
    {
      "monthKey": "2025-12",
      "entityCode": "TOTAL",
      "rankOrder": 1,
      "matchType": "tolerance",
      "salesGapAbs": 78074.37,
      "salesGapPct": 0.0154,
      "salesTotal": 5141613,
      "operatingProfit": 121060.35,
      "operatingMargin": 0.0235,
      "variableCostRatio": 0.5544,
      "fixedCostRatio": 0.6664
    }
  ],
  "rawComparison": [
    {
      "matchMonthKey": "2025-12",
      "entityCode": "TOTAL",
      "metrics": [
        {
          "metricKey": "raw_material_cost",
          "sourceLabel": "原材料费",
          "tagClass": "variable",
          "targetAmountValue": 1518537.24,
          "targetRatioValue": 0.2999,
          "matchAmountValue": 1556292.49,
          "matchRatioValue": 0.3027,
          "deltaAmountValue": -37755.25,
          "deltaRatioValue": -0.0028
        }
      ]
    }
  ]
}
```

Error response examples:

400 invalid month:

```json
{
  "message": "Invalid month parameter. Expected YYYY-MM."
}
```

404 month not found:

```json
{
  "message": "Comparison data not found for 2024-01"
}
```

Required top-level fields:

- `monthKey`
- `entityCode`
- `target`
- `matches`
- `rawComparison`

Optional top-level fields:

- none

Nullable fields:

- any numeric field inside `target`
- `salesGapAbs`
- `salesGapPct`
- `salesTotal`
- `operatingProfit`
- `operatingMargin`
- `variableCostRatio`
- `fixedCostRatio`
- all amount and ratio fields inside `rawComparison.metrics`

Nullable field rules:

- metric-level fields remain `null` when either target or match raw metric is missing

## `POST /api/reports/[month]/generate`

Purpose:

- generate or refresh the cached executive summary snapshot for one selected month

Contract type:

- `ReportGenerateApiResponse`

Primary fixtures:

- `docs/api/examples/reports-generate-2026-03.success.json`
- `docs/api/examples/reports-generate-invalid-month.400.json`
- `docs/api/examples/reports-generate-not-found.404.json`

```json
{
  "ok": true,
  "generated": true,
  "monthKey": "2026-03",
  "entityCode": "TOTAL",
  "reportSnapshot": {
    "id": "rpt_exec_202603_total",
    "reportType": "executive_summary",
    "inputHash": "2b2dc5c2b88792211aee1be7f5022da63d17d0de8f5a76ea5aa0d74ec88a08d4",
    "generatedAt": "2026-04-20T09:00:00.000Z",
    "markdownBody": "# 2026-03 Executive Summary"
  },
  "executiveSummary": {
    "monthKey": "2026-03",
    "entityCode": "TOTAL",
    "oneLineSummary": "2026-03 closed at 506.4 x10k RMB revenue and -16.4 x10k RMB operating profit (-3.2% margin); revenue recovered versus last month while profitability improved sequentially.",
    "kpiCallouts": [
      {
        "label": "Revenue",
        "value": 5063538.63,
        "unit": "amount",
        "commentary": "Current month revenue with month-over-month change of 120.8 x10k RMB."
      }
    ],
    "sections": [
      {
        "title": "Key Changes",
        "points": [
          "Revenue changed 120.8 x10k RMB month over month to 506.4 x10k RMB."
        ]
      }
    ],
    "actions": [
      "Run a margin recovery review on the top variable and semi-fixed cost lines before the next month close."
    ],
    "generatedAt": "2026-04-20T09:00:00.000Z"
  }
}
```

Error response examples:

400 invalid month:

```json
{
  "message": "Invalid month parameter. Expected YYYY-MM."
}
```

404 month not found:

```json
{
  "message": "Report not found for 2024-01"
}
```

Required top-level fields:

- `ok`
- `generated`
- `monthKey`
- `entityCode`
- `reportSnapshot`
- `executiveSummary`

Optional top-level fields:

- none

Nullable fields:

- `reportSnapshot.markdownBody`
- any `value` field inside `executiveSummary.kpiCallouts`

Nullable field rules:

- `generated=false` means an existing snapshot with the same `inputHash` was reused
- `reportSnapshot.markdownBody` may be `null` if markdown persistence is intentionally disabled in a future revision
- `executiveSummary.kpiCallouts[].value` remains `null` when the underlying report metric is unavailable

## `POST /api/reports/[month]/generate-llm`

Purpose:

- reserve the future LLM-based executive summary generation endpoint
- return a deferred response until the dedicated LLM server is configured

Contract type:

- `ReportGenerateLlmDeferredResponse`

Primary fixtures:

- `docs/api/examples/reports-generate-llm.deferred.501.json`
- `docs/api/examples/reports-generate-llm-invalid-month.400.json`
- `docs/api/examples/reports-generate-llm-not-found.404.json`

```json
{
  "ok": false,
  "monthKey": "2026-03",
  "entityCode": "TOTAL",
  "status": "deferred",
  "blockedBy": "llm_server_not_configured",
  "provider": null,
  "message": "LLM executive summary generation is deferred until the dedicated LLM server is configured."
}
```

Error response examples:

400 invalid month:

```json
{
  "message": "Invalid month parameter. Expected YYYY-MM."
}
```

404 month not found:

```json
{
  "message": "Report not found for 2024-01"
}
```

Required top-level fields:

- `ok`
- `monthKey`
- `entityCode`
- `status`
- `blockedBy`
- `provider`
- `message`

Optional top-level fields:

- none

Nullable fields:

- `provider`

Nullable field rules:

- `provider` remains `null` until the actual LLM server/provider integration is selected and configured
- `status=deferred` means this endpoint exists by contract but does not run model inference yet

## `GET /api/uploads`

Purpose:

- return upload history for the upload management screen

Contract type:

- `UploadsApiResponse`

Primary fixture:

- `docs/api/examples/uploads.success.json`

```json
{
  "uploads": [
    {
      "id": "wb_123",
      "sourceFileName": "损益报告_202603.xlsx",
      "status": "ready",
      "uploadedAt": "2026-04-17T09:00:00.000Z",
      "parserVersion": "powershell-v0.2"
    }
  ]
}
```

Required top-level fields:

- `uploads`

Optional top-level fields:

- none

Nullable fields:

- none

## `POST /api/uploads`

Purpose:

- accept one workbook upload, ingest it, and return the saved workbook result

Contract types:

- success: `UploadPostSuccessResponse`
- failure: `UploadPostErrorResponse`

Success response:

```json
{
  "ok": true,
  "workbookId": "wb_123",
  "monthCount": 4,
  "warnings": 0,
  "savedPath": "storage/uploads/1710000000_file.xlsx"
}
```

Failure response:

```json
{
  "ok": false,
  "message": "Only .xlsx files are supported."
}
```

500 ingestion failure:

```json
{
  "ok": false,
  "message": "Failed to ingest workbook."
}
```

Required success fields:

- `ok`
- `workbookId`
- `monthCount`
- `warnings`
- `savedPath`

Required error fields:

- `ok`
- `message`

Optional fields:

- none

Nullable fields:

- none

## Versioning Note

If one of the following changes, downstream response payloads may require a
regeneration step for `reportSnapshot`:

- parser version
- alias dictionary version
- alert rule version
- report spec version
- prompt template version
