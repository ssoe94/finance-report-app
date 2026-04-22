# UI_SCREEN_SPEC

## Purpose

This document defines the actual screen requirements for the executive finance
application.

`UI_SCREEN_SPEC.md` is the primary UI contract.
`DESIGN.md` is only a visual token and inspiration source.
If the two documents conflict, this document wins.

## Design Hierarchy

1. `UI_SCREEN_SPEC.md` controls screen structure, hierarchy, and behavior
2. `DESIGN.md` provides reusable visual tokens such as color, type, spacing,
   and surface treatment

This rule prevents the finance product from inheriting non-finance interaction
patterns from the original inspiration reference.

## Shared UX Principles

- executives must understand the month in under 30 seconds
- interpretation appears before detailed supporting numbers
- complexity is pushed downward, not upward
- the dashboard is the fastest entry point
- mobile layout must preserve summary-first hierarchy

## Screens

### 1. Main Dashboard

Purpose:

- present the latest reporting state
- enable month selection
- surface open risks and recent uploads

Required blocks:

- month selector/calendar
- latest month summary card
- revenue / operating profit trend view
- open alerts panel
- recent upload timeline

### 2. Monthly Report Page

Purpose:

- present the selected month's executive summary and support context

Required blocks:

- executive summary
- KPI snapshot
- month-over-month comparison
- year-over-year comparison
- similar-month comparison
- risk and implication section
- management action proposal section

### 3. Compare Page

Purpose:

- compare one target month against the top similar months

Required blocks:

- target month summary
- similar-month comparison table
- variance or waterfall chart
- operating margin / cost ratio comparison
- concise written interpretation

### 4. Uploads Page

Purpose:

- support workbook ingestion and review parser status

Required blocks:

- file upload area
- upload history
- validation status list
- ingestion result summary

## Visual Principles

- one-screen-at-a-glance priority
- strong hierarchy using summary cards, section labels, and restrained color
- use risk colors only for actual alerts, not for decorative emphasis
- avoid entertainment-app metaphors and audio-style affordances

## Typography And Color

Recommended:

- `DM Sans` for titles and body
- `JetBrains Mono` for numbers and code-like labels
- dark neutral surfaces with finance-specific risk/status accents

Do not let the application feel like a music or media product.

## Interaction Rules

- the selected month should always be visually obvious
- placeholder months must be disabled in selectors
- summary cards should deep-link into report detail when appropriate
- compare actions should stay scoped to the selected month context

## Empty And Loading States

- show clear empty states when no months are available
- keep loading states explicit on upload and report generation actions
- do not expose raw parser jargon to executives on the primary report screen

## 2026-04-22 Executive Summary Layout Update

The primary report screen is a single executive summary, not separate dashboard /
report / compare experiences.

Required one-page blocks:

- overall monthly judgment
- horizontally scrollable report list
- customer-level P&L analysis
- finance-team account review highlights
- core KPI cards
- concise management interpretation
- similar revenue month comparison
- generated summary / cached report status

Customer-level P&L should show total-sales contribution and operating margin
together so executives can see whether a customer is growing profitably.

Finance-team account highlights should use a list layout rather than dense cards.
Each row should explain why the account needs review, with current amount, sales
ratio, and month-over-month delta.
