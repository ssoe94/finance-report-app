import Link from "next/link";
import { formatCurrencyCompact, formatPercent } from "@/lib/format";
import {
  formatPriorityLabel,
  localizeAlertDescription,
  pick,
  type Locale
} from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n-server";
import { shiftMonthKey } from "@/lib/month";
import {
  getAvailableMonths,
  getMonthlyAlerts,
  getMonthlyFact,
  getSimilarMonths
} from "@/lib/repository";
import { generateExecutiveSummary } from "@/lib/services/executive-summary";
import { getReportFinancialAnalysis } from "@/lib/services/financial-analysis";

type ExecutiveSummaryViewProps = {
  month: string;
};

type MonthListItem = ReturnType<typeof getAvailableMonths>[number];
type MonthlyFactRecord = NonNullable<ReturnType<typeof getMonthlyFact>>;

type SparkPoint = {
  height: number;
  isCurrent: boolean;
};

type TimelineItem = MonthListItem & {
  statusTone: "critical" | "watch" | "positive" | "neutral";
  statusLabel: string;
  momDeltaRatio: number | null;
  yoyDeltaRatio: number | null;
  sparkline: SparkPoint[];
  commentary: string;
};

function getSignedPercentText(value: number | null) {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }

  const percent = value * 100;
  const prefix = percent > 0 ? "+" : "";
  return `${prefix}${percent.toFixed(1)}%`;
}

function getDeltaArrow(value: number | null) {
  if (value === null || Number.isNaN(value)) {
    return "•";
  }

  if (value > 0) {
    return "▲";
  }

  if (value < 0) {
    return "▼";
  }

  return "■";
}

function getStatusTone(
  operatingMargin: number | null,
  momDeltaRatio: number | null
): TimelineItem["statusTone"] {
  if (operatingMargin === null) {
    return "neutral";
  }

  if (operatingMargin <= 0 && (momDeltaRatio ?? 0) > 0) {
    return "watch";
  }

  if (operatingMargin <= 0) {
    return "critical";
  }

  if (operatingMargin < 0.03) {
    return "watch";
  }

  return "positive";
}

function getStatusLabel(locale: Locale, tone: TimelineItem["statusTone"]) {
  const labels = {
    critical: {
      ko: "위험",
      zh: "风险"
    },
    watch: {
      ko: "회복 중",
      zh: "恢复中"
    },
    positive: {
      ko: "정상",
      zh: "正常"
    },
    neutral: {
      ko: "확인 필요",
      zh: "待确认"
    }
  } as const;

  return labels[tone][locale];
}

function getMonthMap(months: MonthListItem[]) {
  return new Map(months.map((item) => [item.monthKey, item]));
}

function buildSparkline(values: number[]): SparkPoint[] {
  if (values.length === 0) {
    return [];
  }

  const max = Math.max(...values);
  const normalized =
    max <= 0 ? values.map(() => 0.2) : values.map((value) => Math.max(0.18, value / max));

  return normalized.map((height, index) => ({
    height,
    isCurrent: index === normalized.length - 1
  }));
}

function buildTimelineItems(locale: Locale, months: MonthListItem[]): TimelineItem[] {
  const monthMap = getMonthMap(months);
  const chronological = [...months].reverse();

  return months.map((item) => {
    const previousMonth = monthMap.get(shiftMonthKey(item.monthKey, -1) ?? "");
    const lastYearMonth = monthMap.get(shiftMonthKey(item.monthKey, -12) ?? "");
    const momDeltaRatio =
      item.salesTotal !== null &&
      previousMonth !== undefined &&
      previousMonth.salesTotal !== null &&
      previousMonth.salesTotal !== 0
        ? (item.salesTotal - previousMonth.salesTotal) / previousMonth.salesTotal
        : null;
    const yoyDeltaRatio =
      item.salesTotal !== null &&
      lastYearMonth !== undefined &&
      lastYearMonth.salesTotal !== null &&
      lastYearMonth.salesTotal !== 0
        ? (item.salesTotal - lastYearMonth.salesTotal) / lastYearMonth.salesTotal
        : null;

    const tone = getStatusTone(item.operatingMargin, momDeltaRatio);
    const currentChronologicalIndex = chronological.findIndex(
      (entry) => entry.monthKey === item.monthKey
    );
    const sparklineWindow = chronological
      .slice(Math.max(0, currentChronologicalIndex - 8), currentChronologicalIndex + 1)
      .map((entry) => entry.salesTotal ?? 0);

    return {
      ...item,
      statusTone: tone,
      statusLabel: getStatusLabel(locale, tone),
      momDeltaRatio,
      yoyDeltaRatio,
      sparkline: buildSparkline(sparklineWindow),
      commentary: pick(locale, {
        ko:
          tone === "positive"
            ? "수익성이 유지되는 구간"
            : tone === "watch"
              ? "반등은 있으나 아직 확인 필요"
              : tone === "critical"
                ? "적자 또는 구조 점검 필요"
                : "데이터 확인 필요",
        zh:
          tone === "positive"
            ? "盈利结构相对稳定"
            : tone === "watch"
              ? "已有反弹但仍需确认"
              : tone === "critical"
                ? "仍处亏损或需复盘结构"
                : "需要进一步确认数据"
      })
    };
  });
}

function averageNullable(values: Array<number | null | undefined>) {
  const validValues = values.filter((value): value is number => value !== null && value !== undefined);
  if (validValues.length === 0) {
    return null;
  }

  return validValues.reduce((sum, value) => sum + value, 0) / validValues.length;
}

function getSignedCurrencyDeltaText(value: number | null, locale: Locale) {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }

  if (value === 0) {
    return formatCurrencyCompact(0, locale).replace(/\s?RMB$/, "");
  }

  const prefix = value > 0 ? "+" : "";
  return `${prefix}${formatCurrencyCompact(value, locale).replace(/\s?RMB$/, "")}`;
}

function getSignedPercentPointText(value: number | null) {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }

  const percentPoint = value * 100;
  const prefix = percentPoint > 0 ? "+" : "";
  return `${prefix}${percentPoint.toFixed(1)}%p`;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function getKpiTone(
  delta: number | null,
  average: number | null,
  isRate: boolean,
  inverted: boolean
): "critical" | "watch" | "positive" | "neutral" {
  if (delta === null || average === null || Number.isNaN(delta)) {
    return "neutral";
  }

  const effectiveDelta = inverted ? -delta : delta;
  const threshold = isRate
    ? 0.01
    : Math.max(Math.abs(average) * 0.04, 50000);

  if (effectiveDelta > threshold) {
    return "positive";
  }

  if (effectiveDelta < -threshold) {
    return "critical";
  }

  return "watch";
}

function getKpiToneLabel(
  locale: Locale,
  tone: "critical" | "watch" | "positive" | "neutral"
) {
  switch (tone) {
    case "positive":
      return pick(locale, { ko: "평균 대비 우수", zh: "优于平均" });
    case "critical":
      return pick(locale, { ko: "평균 대비 열위", zh: "劣于平均" });
    case "watch":
      return pick(locale, { ko: "평균 부근", zh: "接近均值" });
    default:
      return pick(locale, { ko: "기준 확인", zh: "检查基准" });
  }
}

function getComparisonPosition(
  delta: number | null,
  average: number | null,
  isRate: boolean
) {
  if (delta === null || average === null) {
    return 50;
  }

  const range = isRate ? 0.08 : Math.max(Math.abs(average) * 0.55, 200000);
  const normalized = clamp(delta / range, -1, 1);
  return 50 + normalized * 34;
}

export async function ExecutiveSummaryView({
  month
}: ExecutiveSummaryViewProps) {
  const locale = await getRequestLocale();
  const fact = getMonthlyFact(month);
  const generatedSummary = generateExecutiveSummary(month, "TOTAL", { locale });
  const analysis = getReportFinancialAnalysis(month, "TOTAL", locale);
  const alerts = getMonthlyAlerts(month, locale);
  const similar = getSimilarMonths(month, 3);
  const months = getAvailableMonths();
  const timelineItems = buildTimelineItems(locale, months);

  if (!fact || !generatedSummary || !analysis) {
    return null;
  }

  const summary = generatedSummary.executiveSummary;
  const localeTag = locale === "ko" ? "ko-KR" : "zh-CN";
  const selectedMonthIndex = months.findIndex((item) => item.monthKey === month);
  const comparisonWindow = (
    selectedMonthIndex >= 0 ? months.slice(selectedMonthIndex, selectedMonthIndex + 12) : months.slice(0, 12)
  )
    .map((item) => getMonthlyFact(item.monthKey))
    .filter((item): item is MonthlyFactRecord => item !== undefined);
  const comparisonLabel = pick(locale, {
    ko: `최근 ${comparisonWindow.length}개월 평균`,
    zh: `最近 ${comparisonWindow.length} 个月平均`
  });
  const kpiCards = [
    {
      label: pick(locale, { ko: "매출", zh: "销售额" }),
      value: formatCurrencyCompact(fact.sales_total, locale),
      averageValue: averageNullable(comparisonWindow.map((item) => item.sales_total)),
      currentValue: fact.sales_total,
      isRate: false,
      inverted: false
    },
    {
      label: pick(locale, { ko: "영업이익", zh: "营业利润" }),
      value: formatCurrencyCompact(fact.operating_profit, locale),
      averageValue: averageNullable(comparisonWindow.map((item) => item.operating_profit)),
      currentValue: fact.operating_profit,
      isRate: false,
      inverted: false
    },
    {
      label: pick(locale, { ko: "영업이익률", zh: "营业利润率" }),
      value: formatPercent(fact.operating_margin),
      averageValue: averageNullable(comparisonWindow.map((item) => item.operating_margin)),
      currentValue: fact.operating_margin,
      isRate: true,
      inverted: false
    },
    {
      label: pick(locale, { ko: "변동비율", zh: "变动成本率" }),
      value: formatPercent(fact.variable_cost_ratio),
      averageValue: averageNullable(comparisonWindow.map((item) => item.variable_cost_ratio)),
      currentValue: fact.variable_cost_ratio,
      isRate: true,
      inverted: true
    },
    {
      label: pick(locale, { ko: "고정비 부담", zh: "固定成本负担" }),
      value: formatPercent(fact.fixed_cost_ratio),
      averageValue: averageNullable(comparisonWindow.map((item) => item.fixed_cost_ratio)),
      currentValue: fact.fixed_cost_ratio,
      isRate: true,
      inverted: true
    }
  ].map((card) => {
    const delta =
      card.averageValue !== null && card.currentValue !== null
        ? card.currentValue - card.averageValue
        : null;
    const tone = getKpiTone(delta, card.averageValue, card.isRate, card.inverted);
    const currentPosition = getComparisonPosition(delta, card.averageValue, card.isRate);

    return {
      ...card,
      tone,
      toneLabel: getKpiToneLabel(locale, tone),
      averageDisplay: card.isRate
        ? formatPercent(card.averageValue)
        : formatCurrencyCompact(card.averageValue, locale).replace(/\s?RMB$/, ""),
      deltaDisplay: card.isRate
        ? getSignedPercentPointText(delta)
        : getSignedCurrencyDeltaText(delta, locale),
      currentPosition,
      comparisonText: pick(locale, {
        ko: `${comparisonLabel} ${
          card.isRate ? formatPercent(card.averageValue) : formatCurrencyCompact(card.averageValue, locale)
        }`,
        zh: `${comparisonLabel} ${
          card.isRate ? formatPercent(card.averageValue) : formatCurrencyCompact(card.averageValue, locale)
        }`
      })
    };
  });

  return (
    <main className="page-grid">
      <section className="hero-panel">
        <div className="hero-grid">
          <div>
            <div className="eyebrow">
              {pick(locale, {
                ko: "월간 경영 요약",
                zh: "月度经营摘要"
              })}
            </div>
            <h1 className="page-title">
              {pick(locale, {
                ko: `${month} 경영진 요약`,
                zh: `${month} 管理层摘要`
              })}
            </h1>
            <p className="hero-copy">{analysis.headline}</p>
            <div className="hero-actions">
              <Link className="button button-compact" href="/uploads">
                {pick(locale, { ko: "손익 파일 업로드", zh: "上传损益文件" })}
              </Link>
            </div>
          </div>

          <div className="summary-card">
            <div className="summary-label">
              {pick(locale, { ko: "이번 달 판단", zh: "本月判断" })}
            </div>
            <div className={`summary-status tone-${analysis.statusTone}`}>
              {analysis.statusLabel}
            </div>
            <div className="summary-foot">
              {pick(locale, { ko: "요약 생성 시각", zh: "摘要生成时间" })}{" "}
              {new Date(summary.generatedAt).toLocaleString(localeTag)}
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>{pick(locale, { ko: "보고서 리스트", zh: "报告列表" })}</h2>
            <p className="section-copy">
              {pick(locale, {
                ko: "월별 손익 보고서를 상태와 추세와 함께 훑어보며, 확인이 필요한 월의 경영 요약으로 바로 이동할 수 있습니다.",
                zh: "可结合状态与趋势浏览各月份损益报告，并直接进入需要查看的月份经营摘要。"
              })}
            </p>
          </div>
        </div>

        <div className="month-switcher">
          <div className="timeline-scroll">
            <div className="timeline-track">
              {timelineItems.map((item) => {
                const active = item.monthKey === month;
                const averageSparkHeight =
                  item.sparkline.length > 0
                    ? Math.round(
                        (item.sparkline.reduce((sum, point) => sum + point.height, 0) /
                          item.sparkline.length) *
                          30
                      )
                    : 0;

                return (
                  <Link
                    key={item.monthKey}
                    className={active ? "timeline-item timeline-item-active" : "timeline-item"}
                    href={`/?month=${item.monthKey}`}
                  >
                    <div className="timeline-top">
                      <div className={`timeline-status-chip timeline-status-${item.statusTone}`}>
                        <span className="timeline-dot" />
                        <span>{item.statusLabel}</span>
                      </div>
                      <div className="timeline-month">{item.monthKey}</div>
                    </div>

                    <div className="timeline-main">
                      <div className="timeline-metric">
                        <div className="timeline-metric-label">
                          {pick(locale, { ko: "매출액", zh: "销售额" })}
                        </div>
                        <div className="timeline-sales">
                          {formatCurrencyCompact(item.salesTotal, locale)}
                        </div>
                      </div>
                      <div className="timeline-metric timeline-metric-right">
                        <div className="timeline-metric-label">
                          {pick(locale, { ko: "영업이익률", zh: "营业利润率" })}
                        </div>
                        <div
                          className={`timeline-margin-circle timeline-margin-circle-${item.statusTone}`}
                        >
                          <span className="timeline-margin-value">
                            {formatPercent(item.operatingMargin)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="timeline-sparkline-wrap" aria-hidden="true">
                      <div className="sparkline-plot">
                        <span
                          className="sparkline-average-line"
                          style={{ bottom: `${averageSparkHeight}px` }}
                        />
                        <div className="sparkline-bars">
                          {item.sparkline.map((point, index) => (
                            <span
                              key={`${item.monthKey}_spark_${index}`}
                              className={
                                point.isCurrent
                                  ? "sparkline-bar sparkline-bar-active"
                                  : "sparkline-bar"
                              }
                              style={{ height: `${Math.round(point.height * 30)}px` }}
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="timeline-hover-copy">
                      <span>YoY {getSignedPercentText(item.yoyDeltaRatio)}</span>
                      <span>{item.commentary}</span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>{pick(locale, { ko: "핵심 KPI", zh: "核心 KPI" })}</h2>
          </div>
        </div>
        <div className="kpi-grid">
          {kpiCards.map((card) => (
            <div key={card.label} className={`stat-card stat-card-kpi tone-${card.tone}`}>
              <div className="stat-card-orb" aria-hidden="true" />
              <div className="stat-card-head">
                <div className="stat-label">{card.label}</div>
                <div className={`stat-trend-inline stat-trend-inline-${card.tone}`}>
                  {card.toneLabel}
                </div>
              </div>
              <div className="stat-value">{card.value}</div>
              <div className="stat-subcopy">{card.comparisonText}</div>
              <div className="stat-compare-shell">
                <div className="stat-compare-meta">
                  <div className="stat-compare-cell">
                    <span className="stat-compare-caption">
                      {pick(locale, { ko: "12M 평균", zh: "12M 平均" })}
                    </span>
                    <strong>{card.averageDisplay}</strong>
                  </div>
                  <div className="stat-compare-cell stat-compare-cell-delta">
                    <span className="stat-compare-caption">
                      {pick(locale, { ko: "차이", zh: "差值" })}
                    </span>
                    <strong className={`stat-compare-delta stat-compare-delta-${card.tone}`}>
                      {card.deltaDisplay}
                    </strong>
                  </div>
                </div>
                <div className="stat-compare-scale" aria-hidden="true">
                  <div className="stat-compare-track" />
                  <div
                    className={`stat-compare-band stat-compare-band-${card.tone}`}
                    style={{
                      left: `${Math.min(50, card.currentPosition)}%`,
                      width: `${Math.abs(card.currentPosition - 50)}%`
                    }}
                  />
                  <span className="stat-compare-marker stat-compare-marker-average" style={{ left: "50%" }} />
                  <span
                    className={`stat-compare-marker stat-compare-marker-current stat-compare-marker-current-${card.tone}`}
                    style={{ left: `${card.currentPosition}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>{pick(locale, { ko: "재무 진단", zh: "财务诊断" })}</h2>
            <p className="section-copy">
              {pick(locale, {
                ko: "이번 달 성과, 손익분기점과의 거리, 전월 및 전년동월 흐름을 함께 해석합니다.",
                zh: "同时解读本月表现、与盈亏平衡点的距离，以及环比和同比变化。"
              })}
            </p>
          </div>
        </div>
        <div className="analysis-grid">
          {analysis.cards.map((card) => (
            <div key={card.label} className={`insight-card tone-${card.tone}`}>
              <div className="stat-label">{card.label}</div>
              <div className="insight-value">{card.value}</div>
              <div className="summary-foot">{card.detail}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>{pick(locale, { ko: "경영 해석", zh: "经营解读" })}</h2>
            <p className="section-copy">
              {pick(locale, {
                ko: "숫자만 나열하지 않고, 무슨 일이 일어났는지와 어떤 액션이 필요한지까지 정리합니다.",
                zh: "不仅展示数字，也整理发生了什么以及接下来需要什么动作。"
              })}
            </p>
          </div>
        </div>
        <div className="split-grid">
          <div className="analysis-stack">
            {analysis.sections.map((section) => (
              <article key={section.title} className="analysis-block">
                <div className="analysis-kicker">{section.title}</div>
                <h3>{section.summary}</h3>
                <div className="bullet-stack">
                  {section.bullets.map((bullet) => (
                    <div key={bullet} className="bullet-item">
                      {bullet}
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>

          <div className="analysis-stack">
            <article className="analysis-block">
              <div className="analysis-kicker">
                {pick(locale, { ko: "경영 액션", zh: "管理动作" })}
              </div>
              <h3>
                {pick(locale, {
                  ko: "다음 리뷰 전에 바로 점검할 항목입니다.",
                  zh: "这是下一次经营回顾前应立即核查的事项。"
                })}
              </h3>
              <div className="bullet-stack">
                {analysis.actions.map((action) => (
                  <div key={action} className="bullet-item">
                    {action}
                  </div>
                ))}
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>{pick(locale, { ko: "유사 매출 월 비교", zh: "相似销售月份比较" })}</h2>
            <p className="section-copy">
              {pick(locale, {
                ko: "매출 규모가 비슷했던 달과 나란히 비교해, 이익률 차이의 원인을 확인합니다.",
                zh: "将本月与销售规模相近的月份并排比较，识别利润率差异的原因。"
              })}
            </p>
          </div>
        </div>
        {similar.length === 0 ? (
          <div className="empty-state">
            <div>
              <h3>
                {pick(locale, {
                  ko: "아직 비교할 유사 월이 없습니다.",
                  zh: "暂时还没有可比较的相似月份。"
                })}
              </h3>
              <p className="muted">
                {pick(locale, {
                  ko: "월별 데이터가 더 쌓이면 유사 월 비교가 자동으로 채워집니다.",
                  zh: "随着月度数据增加，相似月份比较会自动补全。"
                })}
              </p>
            </div>
          </div>
        ) : (
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>{pick(locale, { ko: "항목", zh: "项目" })}</th>
                  <th>{month}</th>
                  {similar.map((item) => (
                    <th key={item.monthKey}>{item.monthKey}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{pick(locale, { ko: "매출", zh: "销售额" })}</td>
                  <td>{formatCurrencyCompact(fact.sales_total, locale)}</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_sales`}>
                      {formatCurrencyCompact(item.salesTotal, locale)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>{pick(locale, { ko: "영업이익", zh: "营业利润" })}</td>
                  <td>{formatCurrencyCompact(fact.operating_profit, locale)}</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_profit`}>
                      {formatCurrencyCompact(item.operatingProfit, locale)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>{pick(locale, { ko: "영업이익률", zh: "营业利润率" })}</td>
                  <td>{formatPercent(fact.operating_margin)}</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_margin`}>
                      {formatPercent(item.operatingMargin)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>{pick(locale, { ko: "변동비율", zh: "变动成本率" })}</td>
                  <td>{formatPercent(fact.variable_cost_ratio)}</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_vc`}>
                      {formatPercent(item.variableCostRatio)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>{pick(locale, { ko: "고정비 부담", zh: "固定成本负担" })}</td>
                  <td>{formatPercent(fact.fixed_cost_ratio)}</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_fc`}>
                      {formatPercent(item.fixedCostRatio)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>{pick(locale, { ko: "매출 차이", zh: "销售差异" })}</td>
                  <td>-</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_gap`}>
                      {formatPercent(item.salesGapPct)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>{pick(locale, { ko: "생성된 경영 요약", zh: "已生成经营摘要" })}</h2>
            <p className="section-copy">
              {pick(locale, {
                ko: "정규화된 fact와 규칙 기반 분석을 조합해 만든 경영진용 요약입니다.",
                zh: "这是基于标准化 fact 与规则分析生成的管理层摘要。"
              })}
            </p>
          </div>
        </div>
        <div className="split-grid">
          <div className="list">
            {summary.sections.map((section) => (
              <div key={section.title} className="list-item" style={{ alignItems: "flex-start" }}>
                <div>
                  <strong>{section.title}</strong>
                  <div className="muted" style={{ marginTop: "0.5rem" }}>
                    {section.points.map((point) => (
                      <p key={point} style={{ margin: "0 0 0.5rem" }}>
                        {point}
                      </p>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="list">
            {summary.actions.map((action) => (
              <div key={action} className="list-item" style={{ alignItems: "flex-start" }}>
                <strong>{action}</strong>
              </div>
            ))}
            <div className="list-item" style={{ alignItems: "flex-start" }}>
              <div>
                <strong>{pick(locale, { ko: "캐시 상태", zh: "缓存状态" })}</strong>
                <div className="muted" style={{ marginTop: "0.35rem" }}>
                  {generatedSummary.generated
                    ? pick(locale, {
                        ko: "이번 요청에서 새로 생성됨",
                        zh: "本次请求中重新生成"
                      })
                    : pick(locale, {
                        ko: "기존 캐시 재사용",
                        zh: "复用既有缓存"
                      })}{" "}
                  {new Date(generatedSummary.reportSnapshot.generatedAt).toLocaleString(localeTag)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="split-grid">
        <section className="panel">
          <div className="section-header">
            <div>
              <h3>{pick(locale, { ko: "리스크 신호", zh: "风险信号" })}</h3>
              <p className="section-copy">
                {pick(locale, {
                  ko: "규칙 기반 경고를 한눈에 볼 수 있게 정리했습니다.",
                  zh: "将规则触发的预警集中展示，便于快速判断。"
                })}
              </p>
            </div>
          </div>
          <div className="alerts">
            {alerts.length === 0 ? (
              <div className="alert-item">
                <strong>
                  {pick(locale, {
                    ko: "중요 경고 없음",
                    zh: "暂无重要预警"
                  })}
                </strong>
                <span className="muted">
                  {pick(locale, {
                    ko: "이번 달에는 규칙 기반 고위험 신호가 포착되지 않았습니다.",
                    zh: "本月未捕捉到规则触发的高风险信号。"
                  })}
                </span>
              </div>
            ) : (
              alerts.map((alert, index) => (
                <div key={`${alert.rule_code}_${index}`} className="alert-item">
                  <div className="alert-meta">
                    <span
                      className={`badge ${
                        alert.priority === "high"
                          ? "badge-high"
                          : alert.priority === "medium"
                            ? "badge-medium"
                            : "badge-watch"
                      }`}
                    >
                      {formatPriorityLabel(locale, alert.priority)}
                    </span>
                    <span className="code">{alert.rule_code}</span>
                  </div>
                  <strong>
                    {localizeAlertDescription(locale, alert.rule_code, alert.description)}
                  </strong>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel">
          <div className="section-header">
            <div>
              <h3>{pick(locale, { ko: "보조 지표", zh: "辅助指标" })}</h3>
              <p className="section-copy">
                {pick(locale, {
                  ko: "손익 구조를 이해할 때 함께 보면 좋은 보조 숫자입니다.",
                  zh: "这些辅助数字有助于理解本月损益结构。"
                })}
              </p>
            </div>
          </div>
          <div className="list">
            <div className="list-item">
              <strong>{pick(locale, { ko: "공헌이익률", zh: "贡献毛利率" })}</strong>
              <span className="muted">{formatPercent(fact.contribution_margin_ratio)}</span>
            </div>
            <div className="list-item">
              <strong>{pick(locale, { ko: "손익분기점 매출", zh: "盈亏平衡销售额" })}</strong>
              <span className="muted">{formatCurrencyCompact(fact.bep_sales, locale)}</span>
            </div>
            <div className="list-item">
              <strong>{pick(locale, { ko: "안전마진", zh: "安全边际" })}</strong>
              <span className="muted">{formatPercent(fact.safety_margin)}</span>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
