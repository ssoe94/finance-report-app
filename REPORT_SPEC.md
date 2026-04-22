# REPORT_SPEC

## 문서 목적

이 문서는 월별 경영진 보고서를 어떤 형식과 문체로 생성해야 하는지 고정한다. 계산값이 같더라도 문서 스타일이 흔들리지 않도록 하는 것이 목적이다.

## 1. 보고서 원칙

- 경영진이 30초 안에 핵심을 이해할 수 있어야 한다.
- 숫자만 나열하지 말고 해석과 시사점을 함께 제공한다.
- 같은 월 데이터를 다시 생성해도 구조와 톤이 일관되어야 한다.
- 설명은 짧고 단정적으로 쓰되 과장하지 않는다.
- 모든 핵심 판단은 수치 근거를 포함한다.

## 2. 보고서 기본 구성

월별 보고서는 아래 순서를 고정한다.

### 1. 이번 달 한 줄 요약

- 가장 중요한 판단 1문장
- 필수 포함 요소:
  - 매출 수준
  - 이익 수준 또는 이익률
  - 핵심 리스크 또는 긍정 요인

예시 구조:

`2026년 3월은 매출은 전월 대비 회복했지만 영업이익률은 여전히 기준 대비 낮아 원가율 관리가 핵심 과제로 남아 있다.`

### 2. 핵심 KPI 5개

반드시 아래 5개를 카드형으로 제공한다.

- 매출
- 영업이익
- 영업이익률
- 변동비율
- 고정비 부담

각 KPI에는 아래를 포함한다.

- 당월 수치
- 전월 대비
- 전년동월 대비
- 간단한 해석 한 줄

### 3. 전월 대비 변화

아래를 반드시 본다.

- 매출 증감
- 영업이익 증감
- 영업이익률 증감
- 변동비율 증감
- 고정비 증감

출력 규칙:

- 숫자 → 원인 해석 → 경영 시사점 순서

### 4. 전년동월 대비 변화

아래를 반드시 본다.

- 매출
- 영업이익
- 영업이익률
- 비용 구조 변화

출력 규칙:

- 단순 성장보다 수익성 동행 여부를 먼저 판단한다.

### 5. 유사 매출 월 비교

타겟 월과 매출이 비슷한 월 3개를 비교한다.

비교 항목:

- 매출
- 영업이익
- 영업이익률
- 변동비율
- 고정비율

비교 목적:

- 매출 규모가 비슷했는데 이익이 왜 달랐는지 설명
- 구조적 개선 또는 악화 징후를 찾기

### 6. 리스크 및 이상 징후

아래 항목을 우선 표기한다.

- 영업이익률 급락
- 고정비 비중 상승
- 매출 유지 대비 이익 감소
- 전월 대비 급격한 원가율 변화

### 7. 경영진 액션 제안

최대 3개까지 제시한다.

형식:

- 무엇을 봐야 하는가
- 왜 지금 중요한가
- 어떤 의사결정 또는 점검이 필요한가

## 3. 문체 규칙

- 문장은 짧게 쓴다.
- 장황한 배경 설명을 금지한다.
- 수식어보다 판단을 우선한다.
- “좋다/나쁘다”보다 “무엇이 바뀌었고 왜 중요한지”를 쓴다.
- “추정컨대”, “아마도” 같은 표현은 최소화한다.
- 불확실하면 단정하지 말고 “추가 확인 필요”로 명시한다.

## 4. 금지 규칙

- 매출 증가만 강조하고 이익 악화를 놓치지 않는다.
- 숫자 근거 없는 추측을 쓰지 않는다.
- 동일 의미를 반복하지 않는다.
- KPI 표와 본문이 서로 다른 메시지를 내지 않게 한다.
- 리스크와 액션 제안을 섞어 쓰지 않는다.

## 5. 분석 관점 규칙

- 매출 증가가 이익 증가로 이어졌는지 반드시 본다.
- 매출 유사월 비교에서는 이익률, 변동비율, 고정비율을 함께 본다.
- 일시적 요인과 구조적 요인을 구분한다.
- 단월 수치보다 최근 흐름과 기준선 이탈 여부를 같이 본다.

## 6. 출력 형태 규칙

### 웹 executive summary

- 상단 한 줄 요약
- KPI 카드 5개
- 핵심 변화 3~5개 bullet
- 리스크 배지
- 액션 제안 1~3개

### 상세 분석 페이지

- KPI 섹션
- 전월/전년동월 비교
- 유사 매출 월 비교
- 이상 징후 설명
- 차트 및 표

### Markdown/PDF export

- 웹 보고서와 동일한 논리 구조 유지
- PDF는 2~3페이지 이내를 목표

## 7. 예시 골격

```md
# 2026-03 Executive Summary

## 이번 달 한 줄 요약

...

## 핵심 KPI

- 매출: ...
- 영업이익: ...
- 영업이익률: ...
- 변동비율: ...
- 고정비 부담: ...

## 전월 대비

...

## 전년동월 대비

...

## 유사 매출 월 비교

...

## 리스크 및 시사점

...

## 경영진 액션 제안

1. ...
2. ...
3. ...
```

## 8. 2026-04-22 Report Layout Update

The executive report must now combine the company-level view and the
customer-level view in the same one-page summary.

### Required Analysis Order

1. Overall executive judgment
2. Report list / month selector
3. Customer-level P&L analysis
4. Finance-team account review highlights
5. Core KPI cards
6. Management interpretation and actions
7. Similar revenue month comparison
8. Generated executive summary and supporting risk signals

### Customer-Level P&L

Customer/entity rows must include:

- customer label and entity code
- sales amount
- operating profit
- operating margin
- contribution to total sales
- status label: loss / watch / healthy / needs review

The customer analysis must answer:

- Which customer is driving sales?
- Which customer is diluting margin?
- Which customer needs cost-account review before management action?

### Finance-Team Account Review Highlights

The report must highlight raw accounts that require finance-team review.

Minimum account groups:

- own-product sales cost
- outsourced-product sales cost
- material cost and sub material cost
- semi-finished goods
- repair/supply variable portion
- electricity variable portion
- inventory and business-tax adjustment
- sales expense
- admin/finance expense
- other operating income and expense

Each highlighted account must show:

- entity/customer
- account name
- current amount
- amount as a percentage of sales
- month-over-month amount delta when available
- reason for finance review

### Style Rule

The executive layer should remain short and decisive. Detailed account review
copy should be practical and audit-oriented so the finance team can use the same
screen for follow-up.
