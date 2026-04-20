import { formatCurrencyCompact, formatPercent } from "../format";
import { Locale, localizeAlertDescription, pick } from "../i18n";
import { shiftMonthKey } from "../month";
import { getAvailableMonths } from "../repository";
import { getCompareApiResponse, getReportApiResponse } from "./report-api";
import type { CompareRawMetricContract, SimilarMonthContract } from "../contracts/api";
import type { EntityCode, TagClass } from "../types";

type AnalysisTone = "critical" | "watch" | "positive" | "neutral";

export type AnalysisCard = {
  label: string;
  value: string;
  detail: string;
  tone: AnalysisTone;
};

export type AnalysisSection = {
  title: string;
  summary: string;
  bullets: string[];
};

export type ReportFinancialAnalysis = {
  headline: string;
  statusLabel: string;
  statusTone: AnalysisTone;
  cards: AnalysisCard[];
  sections: AnalysisSection[];
  actions: string[];
};

export type CompareFinancialAnalysis = {
  headline: string;
  cards: AnalysisCard[];
  sections: AnalysisSection[];
};

function formatSignedCurrencyCompact(value: number | null, locale: Locale) {
  if (value === null) {
    return "-";
  }

  const prefix = value > 0 ? "+" : "";
  return `${prefix}${formatCurrencyCompact(value, locale)}`;
}

function formatSignedPercent(value: number | null) {
  if (value === null) {
    return "-";
  }

  const prefix = value > 0 ? "+" : "";
  return `${prefix}${formatPercent(value)}`;
}

function formatPercentPoint(value: number | null) {
  if (value === null) {
    return "-";
  }

  const signed = value * 100;
  const prefix = signed > 0 ? "+" : "";
  return `${prefix}${signed.toFixed(1)}%p`;
}

function getQuarterStartMonth(month: number) {
  return Math.floor((month - 1) / 3) * 3 + 1;
}

function getQuarterToDateMonths(monthKey: string) {
  const [yearText, monthText] = monthKey.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const quarterStart = getQuarterStartMonth(month);

  return Array.from({ length: month - quarterStart + 1 }, (_, index) => {
    const currentMonth = quarterStart + index;
    return `${year.toString().padStart(4, "0")}-${currentMonth
      .toString()
      .padStart(2, "0")}`;
  });
}

function sumMetric<T extends { monthKey: string }>(
  rows: T[],
  monthKeys: string[],
  selector: (row: T) => number | null
) {
  let total = 0;
  let hasValue = false;

  for (const monthKey of monthKeys) {
    const row = rows.find((item) => item.monthKey === monthKey);
    const value = row ? selector(row) : null;
    if (value !== null) {
      total += value;
      hasValue = true;
    }
  }

  return hasValue ? total : null;
}

function getStatusTone(margin: number | null): AnalysisTone {
  if (margin === null) {
    return "neutral";
  }

  if (margin <= 0) {
    return "critical";
  }

  if (margin < 0.03) {
    return "watch";
  }

  return "positive";
}

function getStatusLabel(locale: Locale, margin: number | null, salesDelta: number | null) {
  if (margin === null) {
    return pick(locale, {
      ko: "데이터 부족",
      zh: "数据不足"
    });
  }

  if (margin <= 0 && (salesDelta ?? 0) > 0) {
    return pick(locale, {
      ko: "회복 중, 아직 정상 아님",
      zh: "正在恢复，尚未健康"
    });
  }

  if (margin <= 0) {
    return pick(locale, {
      ko: "수익성 압박",
      zh: "盈利承压"
    });
  }

  if (margin < 0.03) {
    return pick(locale, {
      ko: "취약한 흑자",
      zh: "盈利脆弱"
    });
  }

  return pick(locale, {
    ko: "안정 구간",
    zh: "健康区间"
  });
}

function isCostDriver(tagClass: TagClass) {
  return tagClass === "variable" || tagClass === "semi_fixed" || tagClass === "core_fixed";
}

function buildDriverSentence(locale: Locale, metric: CompareRawMetricContract) {
  return pick(locale, {
    ko: `${metric.sourceLabel} 비중은 기준월 ${formatPercent(metric.targetRatioValue)}, 비교월 ${formatPercent(metric.matchRatioValue)}로 ${formatPercentPoint(metric.deltaRatioValue)} 차이가 났습니다.`,
    zh: `${metric.sourceLabel} 在目标月占收入 ${formatPercent(metric.targetRatioValue)}，在对比月占收入 ${formatPercent(metric.matchRatioValue)}，差异为 ${formatPercentPoint(metric.deltaRatioValue)}。`
  });
}

function getPeerGapSummary(
  locale: Locale,
  peer: SimilarMonthContract | undefined,
  currentMargin: number | null
) {
  if (!peer) {
    return pick(locale, {
      ko: "유사월 비교 기준이 아직 없습니다.",
      zh: "暂无相近月份基准。"
    });
  }

  const marginGap =
    peer.operatingMargin !== null && currentMargin !== null
      ? currentMargin - peer.operatingMargin
      : null;

  return pick(locale, {
    ko: `${peer.monthKey} 영업이익률은 ${formatPercent(peer.operatingMargin)}이며, 기준월 대비 ${formatPercentPoint(marginGap)} 차이가 있습니다.`,
    zh: `${peer.monthKey} 的营业利润率为 ${formatPercent(peer.operatingMargin)}，与目标月相比差距 ${formatPercentPoint(marginGap)}。`
  });
}

export function getReportFinancialAnalysis(
  monthKey: string,
  entityCode: EntityCode = "TOTAL",
  locale: Locale = "ko"
): ReportFinancialAnalysis | null {
  const report = getReportApiResponse(monthKey, entityCode);
  const compare = getCompareApiResponse(monthKey, entityCode);

  if (!report) {
    return null;
  }

  const months = getAvailableMonths();
  const qtdMonths = getQuarterToDateMonths(monthKey);
  const qtdLastYearMonths = qtdMonths
    .map((key) => shiftMonthKey(key, -12))
    .filter((key): key is string => Boolean(key));

  const quarterSales = sumMetric(months, qtdMonths, (row) => row.salesTotal);
  const quarterProfit = sumMetric(months, qtdMonths, (row) => row.operatingProfit);
  const quarterLastYearSales = sumMetric(months, qtdLastYearMonths, (row) => row.salesTotal);
  const quarterLastYearProfit = sumMetric(months, qtdLastYearMonths, (row) => row.operatingProfit);
  const quarterSalesDeltaRatio =
    quarterSales !== null &&
    quarterLastYearSales !== null &&
    quarterLastYearSales !== 0
      ? (quarterSales - quarterLastYearSales) / quarterLastYearSales
      : null;
  const quarterProfitDelta =
    quarterSales !== null &&
    quarterLastYearSales !== null &&
    quarterProfit !== null &&
    quarterLastYearProfit !== null
      ? quarterProfit - quarterLastYearProfit
      : null;

  const closestPeer = report.similarMonths[0];
  const peerGroup = compare?.rawComparison[0];
  const costDrivers =
    peerGroup?.metrics
      .filter((metric) => isCostDriver(metric.tagClass) && (metric.deltaRatioValue ?? 0) > 0)
      .sort((left, right) => Math.abs(right.deltaRatioValue ?? 0) - Math.abs(left.deltaRatioValue ?? 0))
      .slice(0, 4) ?? [];

  const statusTone = getStatusTone(report.fact.operatingMargin);
  const statusLabel = getStatusLabel(locale, report.fact.operatingMargin, report.mom.salesDelta);
  const breakEvenGap =
    report.fact.salesTotal !== null && report.fact.bepSales !== null
      ? report.fact.salesTotal - report.fact.bepSales
      : null;
  const closestPeerMarginGap =
    closestPeer &&
    closestPeer.operatingMargin !== null &&
    report.fact.operatingMargin !== null
      ? report.fact.operatingMargin - closestPeer.operatingMargin
      : null;
  const topAlert = report.alerts[0]
    ? localizeAlertDescription(locale, report.alerts[0].ruleCode, report.alerts[0].description)
    : pick(locale, {
        ko: "이번 달에는 주요 경고 문구가 없습니다.",
        zh: "本月暂无主要预警说明。"
      });

  const cards: AnalysisCard[] = [
    {
      label: pick(locale, {
        ko: "영업이익률",
        zh: "营业利润率"
      }),
      value: formatPercent(report.fact.operatingMargin),
      detail:
        report.fact.operatingMargin !== null && report.fact.operatingMargin <= 0
          ? pick(locale, {
              ko: "매출은 회복됐지만 아직 적자입니다.",
              zh: "销售恢复了，但本月仍在亏损。"
            })
          : pick(locale, {
              ko: "고정비를 반영한 현재 수익성 수준입니다.",
              zh: "反映固定费用吸收后的当前盈利水平。"
            }),
      tone: statusTone
    },
    {
      label: pick(locale, {
        ko: "전월 대비",
        zh: "环比"
      }),
      value: `${formatSignedPercent(report.mom.salesDeltaRatio)} ${pick(locale, {
        ko: "매출",
        zh: "销售"
      })}`,
      detail: pick(locale, {
        ko: `영업이익은 ${report.mom.baseMonthKey ?? "전월"} 대비 ${formatSignedCurrencyCompact(report.mom.operatingProfitDelta, locale)} 변했습니다.`,
        zh: `营业利润较 ${report.mom.baseMonthKey ?? "上月"} 变动了 ${formatSignedCurrencyCompact(report.mom.operatingProfitDelta, locale)}。`
      }),
      tone: (report.mom.salesDeltaRatio ?? 0) > 0 ? "positive" : "watch"
    },
    {
      label: pick(locale, {
        ko: "전년 동월 대비",
        zh: "同比"
      }),
      value: `${formatSignedPercent(report.yoy.salesDeltaRatio)} ${pick(locale, {
        ko: "매출",
        zh: "销售"
      })}`,
      detail: pick(locale, {
        ko: `영업이익률은 ${report.yoy.baseMonthKey ?? "전년 동월"} 대비 ${formatPercentPoint(report.yoy.operatingMarginDelta)} 변했습니다.`,
        zh: `营业利润率较 ${report.yoy.baseMonthKey ?? "去年同月"} 变化了 ${formatPercentPoint(report.yoy.operatingMarginDelta)}。`
      }),
      tone: (report.yoy.operatingMarginDelta ?? 0) < 0 ? "critical" : "neutral"
    },
    {
      label: pick(locale, {
        ko: "손익분기점 차이",
        zh: "盈亏平衡差距"
      }),
      value: formatSignedCurrencyCompact(breakEvenGap, locale),
      detail: pick(locale, {
        ko: `현재 매출은 손익분기점 대비 ${(breakEvenGap ?? 0) < 0 ? "미달" : "초과"} 상태입니다.`,
        zh: `当前销售额相对盈亏平衡点处于${(breakEvenGap ?? 0) < 0 ? "不足" : "超出"}状态。`
      }),
      tone: (breakEvenGap ?? 0) < 0 ? "critical" : "positive"
    },
    {
      label: pick(locale, {
        ko: "가장 가까운 유사월 차이",
        zh: "最近相近月份差距"
      }),
      value: formatPercentPoint(closestPeerMarginGap),
      detail: closestPeer
        ? pick(locale, {
            ko: `${closestPeer.monthKey}의 영업이익률은 ${formatPercent(closestPeer.operatingMargin)}입니다.`,
            zh: `${closestPeer.monthKey} 的营业利润率为 ${formatPercent(closestPeer.operatingMargin)}。`
          })
        : pick(locale, {
            ko: "비교 가능한 유사월이 아직 없습니다.",
            zh: "暂无可比相近月份。"
          }),
      tone: (closestPeerMarginGap ?? 0) < 0 ? "critical" : "neutral"
    }
  ];

  const sections: AnalysisSection[] = [
    {
      title: pick(locale, {
        ko: "이번 달 상황",
        zh: "本月情况"
      }),
      summary: pick(locale, {
        ko: "매출은 전월보다 회복됐지만 수익성은 아직 0 아래에 머물러 있습니다.",
        zh: "销售较上月恢复，但盈利能力仍低于零。"
      }),
      bullets: [
        pick(locale, {
          ko: `매출은 ${formatCurrencyCompact(report.fact.salesTotal, locale)}로 ${report.mom.baseMonthKey ?? "전월"} 대비 ${formatSignedPercent(report.mom.salesDeltaRatio)} 변했습니다.`,
          zh: `销售额为 ${formatCurrencyCompact(report.fact.salesTotal, locale)}，较 ${report.mom.baseMonthKey ?? "上月"} 变化 ${formatSignedPercent(report.mom.salesDeltaRatio)}。`
        }),
        pick(locale, {
          ko: `영업이익은 ${formatSignedCurrencyCompact(report.mom.operatingProfitDelta, locale)} 변했고 현재 수준은 ${formatCurrencyCompact(report.fact.operatingProfit, locale)}입니다.`,
          zh: `营业利润变动了 ${formatSignedCurrencyCompact(report.mom.operatingProfitDelta, locale)}，当前水平为 ${formatCurrencyCompact(report.fact.operatingProfit, locale)}。`
        }),
        topAlert
      ]
    },
    {
      title: pick(locale, {
        ko: "분기 맥락",
        zh: "季度背景"
      }),
      summary: pick(locale, {
        ko: "이번 달 문제를 단월 이슈가 아니라 분기 흐름 안에서 함께 봐야 합니다.",
        zh: "不能只把本月看成单月问题，而要放在季度走势中观察。"
      }),
      bullets: [
        pick(locale, {
          ko: `분기 누적 매출은 ${formatCurrencyCompact(quarterSales, locale)}이며 전년 동기 ${formatCurrencyCompact(quarterLastYearSales, locale)} 대비 ${formatSignedPercent(quarterSalesDeltaRatio)}입니다.`,
          zh: `季度累计销售额为 ${formatCurrencyCompact(quarterSales, locale)}，较去年同期 ${formatCurrencyCompact(quarterLastYearSales, locale)} 变化 ${formatSignedPercent(quarterSalesDeltaRatio)}。`
        }),
        pick(locale, {
          ko: `분기 누적 영업이익은 ${formatCurrencyCompact(quarterProfit, locale)}이며 전년 동기 대비 ${formatSignedCurrencyCompact(quarterProfitDelta, locale)} 변했습니다.`,
          zh: `季度累计营业利润为 ${formatCurrencyCompact(quarterProfit, locale)}，较去年同期变动 ${formatSignedCurrencyCompact(quarterProfitDelta, locale)}。`
        }),
        pick(locale, {
          ko: `${monthKey} 손익분기점 매출은 ${formatCurrencyCompact(report.fact.bepSales, locale)}이고 현재 차이는 ${formatSignedCurrencyCompact(breakEvenGap, locale)}입니다.`,
          zh: `${monthKey} 的盈亏平衡销售额为 ${formatCurrencyCompact(report.fact.bepSales, locale)}，当前差距为 ${formatSignedCurrencyCompact(breakEvenGap, locale)}。`
        })
      ]
    },
    {
      title: pick(locale, {
        ko: "유사월 벤치마크",
        zh: "相近月份基准"
      }),
      summary: closestPeer
        ? pick(locale, {
            ko: `${closestPeer.monthKey}는 비슷한 매출에서도 흑자 전환이 가능했는지 보여주는 기준입니다.`,
            zh: `${closestPeer.monthKey} 展示了在相近销售规模下是否可以实现盈利。`
          })
        : pick(locale, {
            ko: "유사 매출 벤치마크가 아직 없습니다.",
            zh: "暂无相近销售额基准。"
          }),
      bullets: [
        getPeerGapSummary(locale, closestPeer, report.fact.operatingMargin),
        ...costDrivers.map((metric) => buildDriverSentence(locale, metric))
      ]
    }
  ];

  const actions = [
    pick(locale, {
      ko: "다음 월마감 전까지 불리한 제조원가 항목을 우선 점검하세요.",
      zh: "下次月结前先检查不利的制造成本项目。"
    }),
    pick(locale, {
      ko: "손익분기점 회복 전까지 준고정비 집행을 현재 매출 수준에 맞춰 관리하세요.",
      zh: "盈亏平衡恢复前，应按当前销售规模控制半固定费用。"
    }),
    pick(locale, {
      ko: "가장 가까운 유사월을 영업이익률 회복의 운영 기준으로 삼으세요。",
      zh: "以最近相近月份作为利润率修复的经营基准。"
    })
  ];

  return {
    headline:
      report.fact.operatingMargin !== null && report.fact.operatingMargin <= 0
        ? pick(locale, {
            ko: `${monthKey}는 매출 회복 신호가 있지만 아직 손익분기점 아래에 있습니다.`,
            zh: `${monthKey} 显示出销售恢复，但业务仍低于盈亏平衡点。`
          })
        : pick(locale, {
            ko: `${monthKey}는 흑자를 유지했지만 유사월 대비 효율 개선 여지가 있습니다.`,
            zh: `${monthKey} 保持盈利，但相较相近月份仍有改善空间。`
          }),
    statusLabel,
    statusTone,
    cards,
    sections,
    actions
  };
}

export function getCompareFinancialAnalysis(
  monthKey: string,
  entityCode: EntityCode = "TOTAL",
  locale: Locale = "ko"
): CompareFinancialAnalysis | null {
  const compare = getCompareApiResponse(monthKey, entityCode);

  if (!compare) {
    return null;
  }

  const closestPeer = compare.matches[0];
  const peerMetrics = compare.rawComparison[0]?.metrics ?? [];
  const unfavorableDrivers = peerMetrics
    .filter((metric) => isCostDriver(metric.tagClass) && (metric.deltaRatioValue ?? 0) > 0)
    .sort((left, right) => Math.abs(right.deltaRatioValue ?? 0) - Math.abs(left.deltaRatioValue ?? 0))
    .slice(0, 5);

  const favorableDrivers = peerMetrics
    .filter((metric) => isCostDriver(metric.tagClass) && (metric.deltaRatioValue ?? 0) < 0)
    .sort((left, right) => Math.abs(right.deltaRatioValue ?? 0) - Math.abs(left.deltaRatioValue ?? 0))
    .slice(0, 3);

  const marginGap =
    compare.target.operatingMargin !== null && closestPeer?.operatingMargin !== null
      ? compare.target.operatingMargin - closestPeer.operatingMargin
      : null;
  const fixedGap =
    compare.target.fixedCostRatio !== null && closestPeer?.fixedCostRatio !== null
      ? compare.target.fixedCostRatio - closestPeer.fixedCostRatio
      : null;
  const variableGap =
    compare.target.variableCostRatio !== null && closestPeer?.variableCostRatio !== null
      ? compare.target.variableCostRatio - closestPeer.variableCostRatio
      : null;

  return {
    headline: closestPeer
      ? pick(locale, {
          ko: `${monthKey}는 매출 수준이 비슷한 ${closestPeer.monthKey} 대비 영업이익률이 뒤처집니다.`,
          zh: `${monthKey} 在几乎相同销售规模下，利润率落后于 ${closestPeer.monthKey}。`
        })
      : pick(locale, {
          ko: `${monthKey}에 대한 유사월 벤치마크가 아직 없습니다.`,
          zh: `${monthKey} 暂无相近月份基准。`
        }),
    cards: [
      {
        label: pick(locale, {
          ko: "가장 가까운 유사월",
          zh: "最近相近月份"
        }),
        value: closestPeer?.monthKey ?? "-",
        detail: closestPeer
          ? pick(locale, {
              ko: `매출 차이 ${formatPercent(closestPeer.salesGapPct)}, 비교월 매출 ${formatCurrencyCompact(closestPeer.salesTotal, locale)}입니다.`,
              zh: `销售额差距 ${formatPercent(closestPeer.salesGapPct)}，对比月份销售额 ${formatCurrencyCompact(closestPeer.salesTotal, locale)}。`
            })
          : pick(locale, {
              ko: "추가 월 데이터가 있어야 peer 분석이 가능합니다.",
              zh: "上传更多月份后才可进行 peer 分析。"
            }),
        tone: "neutral"
      },
      {
        label: pick(locale, {
          ko: "마진 차이",
          zh: "利润率差距"
        }),
        value: formatPercentPoint(marginGap),
        detail: closestPeer
          ? pick(locale, {
              ko: `${monthKey} 영업이익률 ${formatPercent(compare.target.operatingMargin)}, 비교월 ${formatPercent(closestPeer.operatingMargin)}입니다.`,
              zh: `${monthKey} 营业利润率 ${formatPercent(compare.target.operatingMargin)}，对比月份为 ${formatPercent(closestPeer.operatingMargin)}。`
            })
          : pick(locale, {
              ko: "비교 가능한 마진 데이터가 없습니다.",
              zh: "暂无可比利润率数据。"
            }),
        tone: (marginGap ?? 0) < 0 ? "critical" : "positive"
      },
      {
        label: pick(locale, {
          ko: "변동비율 차이",
          zh: "变动成本率差距"
        }),
        value: formatPercentPoint(variableGap),
        detail:
          (variableGap ?? 0) > 0
            ? pick(locale, {
                ko: "변동비율이 peer보다 높아 공헌이익을 약화시키고 있습니다.",
                zh: "变动成本率高于 peer，正在压缩边际贡献。"
              })
            : pick(locale, {
                ko: "변동비율은 peer보다 낮아 다른 항목에서 차이가 만들어지고 있습니다.",
                zh: "变动成本率低于 peer，差距可能来自其他项目。"
              }),
        tone: (variableGap ?? 0) > 0 ? "critical" : "positive"
      },
      {
        label: pick(locale, {
          ko: "고정비 부담 차이",
          zh: "固定费用负担差距"
        }),
        value: formatPercentPoint(fixedGap),
        detail:
          (fixedGap ?? 0) > 0
            ? pick(locale, {
                ko: "고정비와 준고정비 부담이 peer보다 무겁습니다.",
                zh: "固定及半固定费用负担高于 peer。"
              })
            : pick(locale, {
                ko: "고정비와 준고정비 부담은 peer보다 낮습니다.",
                zh: "固定及半固定费用负担低于 peer。"
              }),
        tone: (fixedGap ?? 0) > 0 ? "watch" : "positive"
      }
    ],
    sections: [
      {
        title: pick(locale, {
          ko: "불리한 원가 항목",
          zh: "不利成本项目"
        }),
        summary: pick(locale, {
          ko: "비교월보다 매출 대비 비중이 커진 항목입니다.",
          zh: "相比对比月份，占收入比例更高的项目。"
        }),
        bullets:
          unfavorableDrivers.length > 0
            ? unfavorableDrivers.map((metric) => buildDriverSentence(locale, metric))
            : [
                pick(locale, {
                  ko: "눈에 띄는 불리 항목이 아직 식별되지 않았습니다.",
                  zh: "尚未识别出明显不利项目。"
                })
              ]
      },
      {
        title: pick(locale, {
          ko: "완충 요인",
          zh: "缓冲因素"
        }),
        summary: pick(locale, {
          ko: "비교월 대비 개선되어 차이를 일부 줄여준 항목입니다.",
          zh: "相较对比月份有所改善、部分抵消差距的项目。"
        }),
        bullets:
          favorableDrivers.length > 0
            ? favorableDrivers.map((metric) => buildDriverSentence(locale, metric))
            : [
                pick(locale, {
                  ko: "차이를 완화한 항목이 충분히 크지 않았습니다.",
                  zh: "尚无足够显著的缓冲项目。"
                })
              ]
      }
    ]
  };
}
