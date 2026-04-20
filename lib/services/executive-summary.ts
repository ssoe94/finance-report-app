import crypto from "node:crypto";
import {
  createReportSnapshot,
  getLatestReportSnapshot
} from "../repository";
import {
  formatCurrencyCompact,
  formatPercent,
  roundAmount,
  roundRatioDecimal
} from "../format";
import { Locale, localizeAlertDescription, pick } from "../i18n";
import { getReportApiResponse } from "./report-api";
import type {
  ExecutiveSummaryPayloadContract,
  ReportGenerateApiResponse,
  ReportSnapshotContract
} from "../contracts/api";
import type { EntityCode } from "../types";

const SUMMARY_TEMPLATE_VERSION = "executive-summary-v2-locale";

function stableHash(value: unknown) {
  return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function toSnapshotContract(snapshot: {
  id: string;
  reportType: "executive_summary" | "detailed_report";
  inputHash: string;
  generatedAt: string;
  markdownBody: string | null;
}): ReportSnapshotContract {
  return {
    id: snapshot.id,
    reportType: snapshot.reportType,
    inputHash: snapshot.inputHash,
    generatedAt: snapshot.generatedAt,
    markdownBody: snapshot.markdownBody
  };
}

function describeMomentum(
  locale: Locale,
  value: number | null,
  positiveLabel: string,
  negativeLabel: string
) {
  if (value === null) {
    return pick(locale, {
      ko: "비교 기준이 부족합니다",
      zh: "缺少可比基准"
    });
  }

  if (value > 0) {
    return positiveLabel;
  }

  if (value < 0) {
    return negativeLabel;
  }

  return pick(locale, {
    ko: "대체로 보합입니다",
    zh: "基本持平"
  });
}

function buildOneLineSummary(
  locale: Locale,
  report: NonNullable<ReturnType<typeof getReportApiResponse>>
) {
  const revenueText = formatCurrencyCompact(report.fact.salesTotal, locale);
  const marginText = formatPercent(report.fact.operatingMargin);
  const profitText = formatCurrencyCompact(report.fact.operatingProfit, locale);
  const revenueDirection = describeMomentum(
    locale,
    report.mom.salesDelta,
    pick(locale, {
      ko: "전월 대비 회복됐습니다",
      zh: "较上月恢复"
    }),
    pick(locale, {
      ko: "전월 대비 둔화됐습니다",
      zh: "较上月走弱"
    })
  );
  const profitDirection = describeMomentum(
    locale,
    report.mom.operatingProfitDelta,
    pick(locale, {
      ko: "수익성이 개선됐습니다",
      zh: "盈利改善"
    }),
    pick(locale, {
      ko: "수익성이 약화됐습니다",
      zh: "盈利走弱"
    })
  );

  return pick(locale, {
    ko: `${report.monthKey} 매출은 ${revenueText}, 영업이익은 ${profitText}, 영업이익률은 ${marginText}입니다. 매출은 ${revenueDirection}, 수익성은 ${profitDirection}.`,
    zh: `${report.monthKey} 销售额为 ${revenueText}，营业利润为 ${profitText}，营业利润率为 ${marginText}。销售端 ${revenueDirection}，盈利端 ${profitDirection}。`
  });
}

function buildSections(
  locale: Locale,
  report: NonNullable<ReturnType<typeof getReportApiResponse>>
) {
  const changes = [
    pick(locale, {
      ko: `매출은 전월 대비 ${formatCurrencyCompact(report.mom.salesDelta, locale)} 변해 ${formatCurrencyCompact(report.fact.salesTotal, locale)}가 되었습니다.`,
      zh: `销售额较上月变动 ${formatCurrencyCompact(report.mom.salesDelta, locale)}，达到 ${formatCurrencyCompact(report.fact.salesTotal, locale)}。`
    }),
    pick(locale, {
      ko: `영업이익은 ${formatCurrencyCompact(report.mom.operatingProfitDelta, locale)} 변했고 현재 영업이익률은 ${formatPercent(report.fact.operatingMargin)}입니다.`,
      zh: `营业利润变动 ${formatCurrencyCompact(report.mom.operatingProfitDelta, locale)}，当前营业利润率为 ${formatPercent(report.fact.operatingMargin)}。`
    }),
    pick(locale, {
      ko: `변동비율은 ${formatPercent(report.fact.variableCostRatio)}, 고정비 부담은 ${formatPercent(report.fact.fixedCostRatio)}입니다.`,
      zh: `变动成本率为 ${formatPercent(report.fact.variableCostRatio)}，固定费用负担为 ${formatPercent(report.fact.fixedCostRatio)}。`
    })
  ];

  const risks =
    report.alerts.length > 0
      ? report.alerts
          .slice(0, 3)
          .map(
            (alert) =>
              `${alert.ruleCode}: ${localizeAlertDescription(
                locale,
                alert.ruleCode,
                alert.description
              )}`
          )
      : [
          pick(locale, {
            ko: "이번 달에는 규칙형 리스크가 감지되지 않았습니다.",
            zh: "该月份未触发规则型风险。"
          })
        ];

  const similarMonth = report.similarMonths[0];
  const benchmark = similarMonth
    ? [
        pick(locale, {
          ko: `${similarMonth.monthKey}는 가장 가까운 유사 매출 월이며 매출 차이는 ${formatPercent(similarMonth.salesGapPct)}입니다.`,
          zh: `${similarMonth.monthKey} 是最接近的相近销售额月份，销售额差距为 ${formatPercent(similarMonth.salesGapPct)}。`
        }),
        pick(locale, {
          ko: `해당 월의 영업이익률은 ${formatPercent(similarMonth.operatingMargin)}이고, 기준월은 ${formatPercent(report.fact.operatingMargin)}입니다.`,
          zh: `该月份营业利润率为 ${formatPercent(similarMonth.operatingMargin)}，目标月份为 ${formatPercent(report.fact.operatingMargin)}。`
        }),
        pick(locale, {
          ko: `해당 월의 고정비 부담은 ${formatPercent(similarMonth.fixedCostRatio)}이며 기준월은 ${formatPercent(report.fact.fixedCostRatio)}입니다.`,
          zh: `该月份固定费用负担为 ${formatPercent(similarMonth.fixedCostRatio)}，目标月份为 ${formatPercent(report.fact.fixedCostRatio)}。`
        })
      ]
    : [
        pick(locale, {
          ko: "유사 매출 비교 월이 아직 없습니다.",
          zh: "暂无相近销售额对比月份。"
        })
      ];

  return [
    {
      title: pick(locale, {
        ko: "핵심 변화",
        zh: "关键变化"
      }),
      points: changes
    },
    {
      title: pick(locale, {
        ko: "리스크 신호",
        zh: "风险信号"
      }),
      points: risks
    },
    {
      title: pick(locale, {
        ko: "유사 매출 벤치마크",
        zh: "相近销售额基准"
      }),
      points: benchmark
    }
  ];
}

function buildActions(
  locale: Locale,
  report: NonNullable<ReturnType<typeof getReportApiResponse>>
) {
  const actions: string[] = [];

  if ((report.fact.operatingMargin ?? 0) <= 0) {
    actions.push(
      pick(locale, {
        ko: "다음 월마감 전까지 주요 변동비와 준고정비 라인에 대한 마진 회복 리뷰를 진행하세요.",
        zh: "下次月结前请复盘主要变动成本和半固定费用项目。"
      })
    );
  }

  if (
    report.similarMonths[0] &&
    (report.similarMonths[0].operatingMargin ?? 0) > (report.fact.operatingMargin ?? 0)
  ) {
    actions.push(
      pick(locale, {
        ko: "가장 가까운 유사월을 영업이익률과 고정비 통제의 운영 기준으로 삼으세요.",
        zh: "请将最近相近月份作为利润率和固定费用纪律的经营基准。"
      })
    );
  }

  if ((report.fact.fixedCostRatio ?? 0) > 0.65) {
    actions.push(
      pick(locale, {
        ko: "손익분기점 회복 전까지 선택적 지출과 준고정비는 현재 매출 수준에 맞춰 보수적으로 관리하세요.",
        zh: "盈亏平衡恢复前请按当前销售规模严格控制可选支出与半固定费用。"
      })
    );
  }

  if (actions.length === 0) {
    actions.push(
      pick(locale, {
        ko: "현재 운영 계획을 유지하되 영업이익률, 손익분기점 매출, 유사월 차이를 계속 추적하세요.",
        zh: "维持当前经营方案，并持续跟踪利润率、盈亏平衡销售额与相近月份差距。"
      })
    );
  }

  return actions.slice(0, 3);
}

function buildExecutiveSummaryPayload(
  locale: Locale,
  report: NonNullable<ReturnType<typeof getReportApiResponse>>
): ExecutiveSummaryPayloadContract {
  return {
    monthKey: report.monthKey,
    entityCode: report.entityCode,
    oneLineSummary: buildOneLineSummary(locale, report),
    kpiCallouts: [
      {
        label: pick(locale, {
          ko: "매출",
          zh: "销售额"
        }),
        value: roundAmount(report.fact.salesTotal),
        unit: "amount",
        commentary: pick(locale, {
          ko: `전월 대비 변화는 ${formatCurrencyCompact(report.mom.salesDelta, locale)}입니다.`,
          zh: `较上月变化 ${formatCurrencyCompact(report.mom.salesDelta, locale)}。`
        })
      },
      {
        label: pick(locale, {
          ko: "영업이익",
          zh: "营业利润"
        }),
        value: roundAmount(report.fact.operatingProfit),
        unit: "amount",
        commentary: pick(locale, {
          ko: `전월 대비 변화는 ${formatCurrencyCompact(report.mom.operatingProfitDelta, locale)}입니다.`,
          zh: `较上月变化 ${formatCurrencyCompact(report.mom.operatingProfitDelta, locale)}。`
        })
      },
      {
        label: pick(locale, {
          ko: "영업이익률",
          zh: "营业利润率"
        }),
        value: roundRatioDecimal(report.fact.operatingMargin),
        unit: "ratio",
        commentary: pick(locale, {
          ko: "고정비 반영 후의 현재 수익성 수준입니다.",
          zh: "反映固定费用吸收后的当前盈利水平。"
        })
      },
      {
        label: pick(locale, {
          ko: "변동비율",
          zh: "变动成本率"
        }),
        value: roundRatioDecimal(report.fact.variableCostRatio),
        unit: "ratio",
        commentary: pick(locale, {
          ko: "매출 대비 생산 원가 전환 수준을 보여줍니다.",
          zh: "展示收入转化为生产成本的比例。"
        })
      },
      {
        label: pick(locale, {
          ko: "고정비 부담",
          zh: "固定费用负担"
        }),
        value: roundRatioDecimal(report.fact.fixedCostRatio),
        unit: "ratio",
        commentary: pick(locale, {
          ko: "매출 중 고정비와 준고정비가 차지하는 비중입니다.",
          zh: "显示收入中固定及半固定费用占比。"
        })
      }
    ],
    sections: buildSections(locale, report),
    actions: buildActions(locale, report),
    generatedAt: new Date().toISOString()
  };
}

function renderExecutiveSummaryMarkdown(
  locale: Locale,
  payload: ExecutiveSummaryPayloadContract
) {
  const kpis = payload.kpiCallouts
    .map((item) => {
      const valueText =
        item.unit === "amount"
          ? formatCurrencyCompact(item.value, locale)
          : formatPercent(item.value);
      return `- ${item.label}: ${valueText} - ${item.commentary}`;
    })
    .join("\n");

  const sections = payload.sections
    .map(
      (section) =>
        `## ${section.title}\n\n${section.points.map((point) => `- ${point}`).join("\n")}`
    )
    .join("\n\n");

  const actions = payload.actions.map((action, index) => `${index + 1}. ${action}`).join("\n");

  return locale === "ko"
    ? `# ${payload.monthKey} 경영 요약\n\n## 한 줄 요약\n\n${payload.oneLineSummary}\n\n## 핵심 지표\n\n${kpis}\n\n${sections}\n\n## 경영 액션\n\n${actions}`
    : `# ${payload.monthKey} 执行摘要\n\n## 一句话总结\n\n${payload.oneLineSummary}\n\n## 核心指标\n\n${kpis}\n\n${sections}\n\n## 管理动作\n\n${actions}`;
}

export function generateExecutiveSummary(
  monthKey: string,
  entityCode: EntityCode = "TOTAL",
  options?: { forceRefresh?: boolean; locale?: Locale }
): ReportGenerateApiResponse | null {
  const locale = options?.locale ?? "ko";
  const report = getReportApiResponse(monthKey, entityCode);
  if (!report) {
    return null;
  }

  const inputHash = stableHash({
    templateVersion: SUMMARY_TEMPLATE_VERSION,
    locale,
    monthKey: report.monthKey,
    entityCode: report.entityCode,
    status: report.status,
    fact: report.fact,
    previousMonthFact: report.previousMonthFact,
    sameMonthLastYearFact: report.sameMonthLastYearFact,
    mom: report.mom,
    yoy: report.yoy,
    alerts: report.alerts,
    similarMonths: report.similarMonths
  });

  const latestSnapshot = getLatestReportSnapshot(monthKey, entityCode, "executive_summary");

  if (
    !options?.forceRefresh &&
    latestSnapshot &&
    latestSnapshot.inputHash === inputHash &&
    latestSnapshot.jsonPayload
  ) {
    return {
      ok: true,
      generated: false,
      monthKey,
      entityCode,
      reportSnapshot: toSnapshotContract(latestSnapshot),
      executiveSummary: JSON.parse(latestSnapshot.jsonPayload) as ExecutiveSummaryPayloadContract
    };
  }

  const payload = buildExecutiveSummaryPayload(locale, report);
  const markdownBody = renderExecutiveSummaryMarkdown(locale, payload);
  const snapshot = createReportSnapshot({
    monthKey,
    entityCode,
    reportType: "executive_summary",
    inputHash,
    markdownBody,
    jsonPayload: JSON.stringify(payload)
  });

  return {
    ok: true,
    generated: true,
    monthKey,
    entityCode,
    reportSnapshot: toSnapshotContract(snapshot),
    executiveSummary: payload
  };
}
