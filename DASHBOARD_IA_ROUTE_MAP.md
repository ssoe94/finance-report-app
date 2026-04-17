# DASHBOARD_IA_ROUTE_MAP

## Purpose

This document defines the information architecture, page routes, and API entry
points for the executive reporting web application.

The route map explains where information lives.
The detailed JSON response contracts live in `API_RESPONSE_CONTRACT.md`.

## Top-Level IA

1. Dashboard
2. Monthly Report
3. Compare
4. Uploads

## Primary User Flows

### Executive flow

1. Open dashboard
2. Select month from calendar/list
3. Review executive summary and KPI snapshot
4. Open similar-month comparison when needed
5. Export markdown or PDF when needed

### Admin flow

1. Open uploads page
2. Upload monthly workbook
3. Review validation status
4. Confirm newly available reporting months

## Route Map

### `/`

Dashboard page.

Purpose:

- show latest reporting state at a glance
- provide month selection entry point
- surface top alerts and upload status

### `/reports/[month]`

Monthly executive report.

Purpose:

- show the selected month's executive summary
- show KPI snapshot, comparisons, alerts, and action suggestions

### `/compare/[month]`

Similar-month comparison page.

Purpose:

- compare selected month against the closest revenue peers within the same
  entity

### `/uploads`

Upload and ingestion management page.

Purpose:

- upload source workbooks
- review parser validation and ingestion history

### `/settings`

Optional V1.1+ page.

Purpose:

- alias dictionary management
- parser/rule version visibility
- export settings

## Recommended App Router Structure

```text
app/
  page.tsx
  reports/
    [month]/
      page.tsx
  compare/
    [month]/
      page.tsx
  uploads/
    page.tsx
  settings/
    page.tsx
  api/
    months/
      route.ts
    reports/
      [month]/
        route.ts
      [month]/
        generate/
          route.ts
    compare/
      [month]/
        route.ts
    uploads/
      route.ts
    exports/
      [month]/
        route.ts
```

## API Endpoints

### `GET /api/months`

Returns available months for calendar/list selection.

### `GET /api/reports/[month]`

Returns full backend context for the monthly report page.

### `POST /api/reports/[month]/generate`

Generates or refreshes the executive summary snapshot.

### `GET /api/compare/[month]`

Returns comparison context for similar-month analysis.

### `POST /api/uploads`

Uploads a workbook and triggers ingestion.

### `GET /api/uploads`

Returns upload history and validation summaries.

### `GET /api/exports/[month]`

Returns markdown or PDF export output.

## Response Contract Rule

Route design alone is not enough.
The frontend and backend must both implement the JSON shapes defined in:

- [API_RESPONSE_CONTRACT.md](D:\dev\finance_report\API_RESPONSE_CONTRACT.md)

## Data Dependencies By Page

### Dashboard

- `vw_monthly_summary`
- latest `report_snapshots`
- recent `source_workbooks`

### Monthly Report

- `vw_monthly_report_context`
- `monthly_raw_metrics`
- `similar_month_matches`
- `report_snapshots`

### Compare

- selected `monthly_facts`
- `similar_month_matches`
- selected and matched `monthly_raw_metrics`

### Uploads

- `source_workbooks`
- `validation_results`

## Navigation Principle

Primary navigation remains simple:

- Dashboard
- Reports
- Compare
- Uploads

Month selection is the main interaction model.
Executives should reach the report screen in one or two clicks.
