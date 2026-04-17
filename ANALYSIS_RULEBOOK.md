# ANALYSIS_RULEBOOK

## 문서 목적

이 문서는 보고서 문체가 아니라 분석 로직 자체를 정의한다. 원칙은 다음과 같다.

- 계산, 분류, 비교, 경고는 코드로 구현한다.
- 해석, 요약, 문장화는 LLM이 수행한다.

## 1. 표준 지표 정의

### 기본 지표

- `sales = 매출`
- `operating_profit = 영업이익`
- `operating_margin = operating_profit / sales`
- `variable_cost = 변동비`
- `variable_cost_ratio = variable_cost / sales`
- `fixed_cost = core_fixed + semi_fixed`
- `fixed_cost_ratio = fixed_cost / sales`
- `contribution_margin = sales - variable_cost`
- `contribution_margin_ratio = contribution_margin / sales`

### 보조 지표

- `fixed_cost_burden = fixed_cost / sales`
- `bep_sales = fixed_cost / contribution_margin_ratio`
- `safety_margin = (sales - bep_sales) / sales`

## 2. 비교 계산식

### 전월 대비

- `mom_abs = current - previous_month`
- `mom_pct = (current - previous_month) / abs(previous_month)`

전월 값이 0 또는 null이면:

- `mom_abs`만 계산
- `mom_pct`는 null 처리

### 전년동월 대비

- `yoy_abs = current - same_month_last_year`
- `yoy_pct = (current - same_month_last_year) / abs(same_month_last_year)`

전년동월 값이 없으면:

- `yoy_abs`, `yoy_pct` 모두 null
- 보고서에는 “전년동월 데이터 없음”으로 명시

## 3. 유사 매출 월 정의

### 1차 정의

타겟 월 대비 매출 차이 `±5%` 이내인 월

### 2차 정의

1차 조건이 3개 미만이면, 타겟 월과의 절대 매출 차이가 가장 작은 월 상위 3개

### 비교 우선순위

1. 최근 12개월 내 유사월
2. 전체 기간 유사월

### 제외 규칙

- 타겟 월 자체는 제외
- 미래 placeholder 월은 제외
- 매출 0월은 제외

## 4. 경고 트리거

다음 규칙 중 하나라도 만족하면 alert 후보로 등록한다.

### 수익성 경고

- 영업이익률이 `0 이하`로 전환
- 영업이익률이 최근 6개월 평균 대비 `2%p 이상 하락`

### 원가 경고

- 변동비율이 최근 6개월 평균 대비 `2%p 이상 상승`
- 매출은 유지되는데 영업이익이 감소

권장 구현:

- `sales change within ±3%`
- `operating_profit <= -10%`

### 고정비 경고

- 고정비가 최근 3개월 평균 대비 `5% 이상 증가`
- 고정비율이 최근 6개월 평균 대비 `2%p 이상 상승`

### 구조 경고

- `sales > previous_month` 이지만 `operating_margin < previous_month`
- 유사 매출 월 대비 이익률이 최하위
- `safety_margin < 0.1`

## 5. 유사 월 비교 로직

유사 월 비교에서는 아래 순서로 차이를 읽는다.

1. 매출이 비슷한가
2. 영업이익과 영업이익률이 어떤가
3. 변동비율이 더 높은가
4. 고정비 비중이 더 높은가
5. 결과적으로 이익 차이가 어디서 발생했는가

### 기본 해석 규칙

- 매출이 유사하고 이익률이 낮으면 비용 구조 문제를 우선 의심
- 변동비율이 높으면 원가/믹스/단가 문제 후보
- 고정비율이 높으면 운영 효율 또는 고정비 집행 문제 후보

## 6. 요약문 생성 규칙

LLM은 아래 순서로 문장을 만든다.

1. 숫자
2. 해석
3. 경영 시사점

예시:

`매출은 전월 대비 6.2% 증가했지만 영업이익률은 1.8%p 하락했다. 원가율 상승이 매출 증가 효과를 상쇄한 것으로 해석된다. 단가·믹스·외주비 집행 점검이 우선 과제다.`

## 7. 코드와 LLM의 책임 분리

### 코드가 반드시 담당

- 월 식별
- 지표 계산
- MoM/YoY 계산
- 유사 매출 월 탐색
- 경고 트리거 판정
- 기준선 계산
- 차트용 데이터 구성

### LLM이 담당

- 핵심 코멘트 작성
- 원인과 시사점 분리 표현
- 경영진용 압축 서술
- Markdown 문서화

## 8. 데이터 부족 시 처리 규칙

- 전월 데이터가 없으면 MoM 섹션 축소
- 전년동월 데이터가 없으면 YoY 섹션 축소
- 유사월이 1개만 있으면 1개만 비교
- 경고 없음이면 “중대한 이상 징후 없음”으로만 짧게 표기

## 9. 구현 우선순위

### V1 필수

- 표준 KPI 계산
- MoM / YoY
- 유사 매출 월 3개
- 경고 트리거
- executive summary 생성

### V1.1 이후

- 사업부/제품 믹스 기반 상세 원인 분해
- waterfall/variance 분석
- 규칙 기반 액션 추천 고도화
