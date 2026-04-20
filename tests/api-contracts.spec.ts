import {
  assertApiErrorResponse,
  assertCompareApiResponse,
  assertCompareMetricPayload,
  assertMonthsApiResponse,
  assertNullableReportFieldsForContract,
  assertReportGenerateLlmDeferredResponse,
  assertReportGenerateApiResponse,
  assertReportApiResponse,
  assertUploadPostErrorResponse,
  assertUploadPostSuccessResponse,
  assertUploadsApiResponse
} from "../lib/contracts/assertions";
import type {
  CompareApiResponse,
  MonthsApiResponse,
  ReportGenerateLlmDeferredResponse,
  ReportGenerateApiResponse,
  ReportApiResponse,
  UploadsApiResponse
} from "../lib/contracts/api";
import {
  handleGetCompareMonth,
  handleGetMonths,
  handleGetReportMonth,
  handleGetUploads,
  handlePostGenerateLlmReport,
  handlePostGenerateReport,
  handlePostUpload
} from "../lib/services/api-handlers";

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

const reportFixture = {
  monthKey: "2026-03",
  entityCode: "TOTAL",
  status: "ready",
  available: true,
  snapshot: {
    workbookId: "wb_123",
    sourceFileName: "损益报告_202603.xlsx",
    snapshotYear: 2026,
    snapshotMonth: 3,
    parserVersion: "powershell-v0.2"
  },
  fact: {
    salesTotal: 5063538.63,
    grossProfit: 434878.05,
    variableCost: 2671939.6,
    fixedCost: 3409770.71,
    semiFixedCost: 2487292.74,
    discretionaryCost: -17654.26,
    contributionMargin: 2391599.03,
    contributionMarginRatio: 0.4723,
    operatingProfit: -163871.76,
    operatingMargin: -0.0324,
    variableCostRatio: 0.5277,
    fixedCostRatio: 0.6734,
    bepSales: 7219230.94,
    safetyMargin: -0.4257
  },
  previousMonthFact: {
    monthKey: "2026-02",
    entityCode: "TOTAL",
    salesTotal: 3855056.31,
    grossProfit: 7638.39,
    variableCost: 2231549.22,
    fixedCost: 3095355.45,
    semiFixedCost: 2149987.69,
    discretionaryCost: -110232.78,
    contributionMargin: 1623507.09,
    contributionMarginRatio: 0.4211,
    operatingProfit: -602139.91,
    operatingMargin: -0.1562,
    variableCostRatio: 0.5789,
    fixedCostRatio: 0.8029,
    bepSales: 7349995.35,
    safetyMargin: -0.9066
  },
  sameMonthLastYearFact: null,
  mom: {
    baseMonthKey: "2026-02",
    baseFact: {
      monthKey: "2026-02",
      entityCode: "TOTAL",
      salesTotal: 3855056.31,
      grossProfit: 7638.39,
      variableCost: 2231549.22,
      fixedCost: 3095355.45,
      semiFixedCost: 2149987.69,
      discretionaryCost: -110232.78,
      contributionMargin: 1623507.09,
      contributionMarginRatio: 0.4211,
      operatingProfit: -602139.91,
      operatingMargin: -0.1562,
      variableCostRatio: 0.5789,
      fixedCostRatio: 0.8029,
      bepSales: 7349995.35,
      safetyMargin: -0.9066
    },
    salesDelta: 1208482.32,
    salesDeltaRatio: 0.3135,
    operatingProfitDelta: 438268.15,
    operatingMarginDelta: 0.1238
  },
  yoy: {
    baseMonthKey: null,
    baseFact: null,
    salesDelta: null,
    salesDeltaRatio: null,
    operatingProfitDelta: null,
    operatingMarginDelta: null
  },
  alerts: [
    {
      priority: "high",
      ruleCode: "op_margin_non_positive",
      description: "Operating margin fell to zero or below and needs immediate review.",
      actualValue: -0.0324,
      baselineValue: 0,
      deltaValue: -0.0324
    }
  ],
  similarMonths: [
    {
      monthKey: "2025-12",
      entityCode: "TOTAL",
      rankOrder: 1,
      matchType: "tolerance",
      salesGapAbs: 78074.37,
      salesGapPct: 0.0154,
      salesTotal: 5141613,
      operatingProfit: 121060.35,
      operatingMargin: 0.0235,
      variableCostRatio: 0.5544,
      fixedCostRatio: 0.6664
    }
  ],
  reportSnapshot: null
} satisfies ReportApiResponse;

const reportAllNullableFixture = {
  ...reportFixture,
  monthKey: "2024-01",
  previousMonthFact: null,
  sameMonthLastYearFact: null,
  mom: {
    baseMonthKey: null,
    baseFact: null,
    salesDelta: null,
    salesDeltaRatio: null,
    operatingProfitDelta: null,
    operatingMarginDelta: null
  },
  yoy: {
    baseMonthKey: null,
    baseFact: null,
    salesDelta: null,
    salesDeltaRatio: null,
    operatingProfitDelta: null,
    operatingMarginDelta: null
  },
  reportSnapshot: null
} satisfies ReportApiResponse;

const compareFixture = {
  monthKey: "2026-03",
  entityCode: "TOTAL",
  target: {
    salesTotal: 5063538.63,
    operatingProfit: -163871.76,
    operatingMargin: -0.0324,
    variableCostRatio: 0.5277,
    fixedCostRatio: 0.6734
  },
  matches: [
    {
      monthKey: "2025-12",
      entityCode: "TOTAL",
      rankOrder: 1,
      matchType: "tolerance",
      salesGapAbs: 78074.37,
      salesGapPct: 0.0154,
      salesTotal: 5141613,
      operatingProfit: 121060.35,
      operatingMargin: 0.0235,
      variableCostRatio: 0.5544,
      fixedCostRatio: 0.6664
    }
  ],
  rawComparison: [
    {
      matchMonthKey: "2025-12",
      entityCode: "TOTAL",
      metrics: [
        {
          metricKey: "raw_material_cost",
          sourceLabel: "原材料费",
          tagClass: "variable",
          targetAmountValue: 1289959.84,
          targetRatioValue: 0.2999,
          matchAmountValue: 1427856.59,
          matchRatioValue: 0.3027,
          deltaAmountValue: -137896.75,
          deltaRatioValue: -0.0028
        }
      ]
    }
  ]
} satisfies CompareApiResponse;

const monthsFixture = {
  months: [
    {
      monthKey: "2026-03",
      available: true,
      hasAlert: true,
      salesTotal: 5063538.63,
      operatingProfit: -163871.76,
      operatingMargin: -0.0324
    }
  ]
} satisfies MonthsApiResponse;

const uploadsFixture = {
  uploads: [
    {
      id: "wb_123",
      sourceFileName: "损益报告_202603.xlsx",
      status: "ready",
      uploadedAt: "2026-04-17T09:00:00.000Z",
      parserVersion: "powershell-v0.2"
    }
  ]
} satisfies UploadsApiResponse;

const generateFixture = {
  ok: true,
  generated: true,
  monthKey: "2026-03",
  entityCode: "TOTAL",
  reportSnapshot: {
    id: "rpt_exec_202603_total",
    reportType: "executive_summary",
    inputHash: "abc123",
    generatedAt: "2026-04-20T09:00:00.000Z",
    markdownBody: "# 2026-03 Executive Summary"
  },
  executiveSummary: {
    monthKey: "2026-03",
    entityCode: "TOTAL",
    oneLineSummary:
      "2026-03 closed at RMB 5.06M revenue and RMB -0.16M operating profit (-3.24% margin); revenue recovered versus last month while profitability improved sequentially.",
    kpiCallouts: [
      {
        label: "Revenue",
        value: 5063538.63,
        unit: "amount",
        commentary: "Current month revenue with month-over-month change of RMB 1.21M."
      }
    ],
    sections: [
      {
        title: "Key Changes",
        points: ["Revenue changed RMB 1.21M month over month to RMB 5.06M."]
      }
    ],
    actions: [
      "Run a margin recovery review on the top variable and semi-fixed cost lines before the next month close."
    ],
    generatedAt: "2026-04-20T09:00:00.000Z"
  }
} satisfies ReportGenerateApiResponse;

const generateLlmDeferredFixture = {
  ok: false,
  monthKey: "2026-03",
  entityCode: "TOTAL",
  status: "deferred",
  blockedBy: "llm_server_not_configured",
  provider: null,
  message:
    "LLM executive summary generation is deferred until the dedicated LLM server is configured."
} satisfies ReportGenerateLlmDeferredResponse;

async function main() {
  const reportSuccess = handleGetReportMonth("2026-03", {
    isValidMonthKey: () => true,
    getReportApiResponse: () => reportFixture
  });
  expect(reportSuccess.status === 200, "Report success should return 200.");
  assertReportApiResponse(reportSuccess.body);
  assertNullableReportFieldsForContract(reportSuccess.body);

  const reportNullable = handleGetReportMonth("2024-01", {
    isValidMonthKey: () => true,
    getReportApiResponse: () => reportAllNullableFixture
  });
  expect(reportNullable.status === 200, "Nullable report fixture should return 200.");
  assertReportApiResponse(reportNullable.body);
  assertNullableReportFieldsForContract(reportNullable.body);
  expect(reportNullable.body.previousMonthFact === null, "previousMonthFact should allow null.");
  expect(
    reportNullable.body.sameMonthLastYearFact === null,
    "sameMonthLastYearFact should allow null."
  );
  expect(reportNullable.body.reportSnapshot === null, "reportSnapshot should allow null.");

  const reportInvalid = handleGetReportMonth("2026-13", {
    isValidMonthKey: () => false,
    getReportApiResponse: () => null
  });
  expect(reportInvalid.status === 400, "Invalid report month should return 400.");
  assertApiErrorResponse(reportInvalid.body);

  const reportMissing = handleGetReportMonth("2024-01", {
    isValidMonthKey: () => true,
    getReportApiResponse: () => null
  });
  expect(reportMissing.status === 404, "Missing report month should return 404.");
  assertApiErrorResponse(reportMissing.body);

  const compareSuccess = handleGetCompareMonth("2026-03", {
    isValidMonthKey: () => true,
    getCompareApiResponse: () => compareFixture
  });
  expect(compareSuccess.status === 200, "Compare success should return 200.");
  assertCompareApiResponse(compareSuccess.body);
  assertCompareMetricPayload(compareSuccess.body);

  const compareInvalid = handleGetCompareMonth("2026-99", {
    isValidMonthKey: () => false,
    getCompareApiResponse: () => null
  });
  expect(compareInvalid.status === 400, "Invalid compare month should return 400.");
  assertApiErrorResponse(compareInvalid.body);

  const compareMissing = handleGetCompareMonth("2024-01", {
    isValidMonthKey: () => true,
    getCompareApiResponse: () => null
  });
  expect(compareMissing.status === 404, "Missing compare month should return 404.");
  assertApiErrorResponse(compareMissing.body);

  const generateSuccess = handlePostGenerateReport("2026-03", {
    isValidMonthKey: () => true,
    generateExecutiveSummary: () => generateFixture
  });
  expect(generateSuccess.status === 200, "Generate success should return 200.");
  assertReportGenerateApiResponse(generateSuccess.body);

  const generateInvalid = handlePostGenerateReport("2026-13", {
    isValidMonthKey: () => false,
    generateExecutiveSummary: () => null
  });
  expect(generateInvalid.status === 400, "Invalid generate month should return 400.");
  assertApiErrorResponse(generateInvalid.body);

  const generateMissing = handlePostGenerateReport("2024-01", {
    isValidMonthKey: () => true,
    generateExecutiveSummary: () => null
  });
  expect(generateMissing.status === 404, "Missing generate month should return 404.");
  assertApiErrorResponse(generateMissing.body);

  const generateLlmDeferred = handlePostGenerateLlmReport("2026-03", {
    isValidMonthKey: () => true,
    getReportApiResponse: () => reportFixture
  });
  expect(generateLlmDeferred.status === 501, "Deferred LLM generate should return 501.");
  assertReportGenerateLlmDeferredResponse(generateLlmDeferred.body);

  const generateLlmInvalid = handlePostGenerateLlmReport("2026-13", {
    isValidMonthKey: () => false,
    getReportApiResponse: () => null
  });
  expect(generateLlmInvalid.status === 400, "Invalid LLM generate month should return 400.");
  assertApiErrorResponse(generateLlmInvalid.body);

  const generateLlmMissing = handlePostGenerateLlmReport("2024-01", {
    isValidMonthKey: () => true,
    getReportApiResponse: () => null
  });
  expect(generateLlmMissing.status === 404, "Missing LLM generate month should return 404.");
  assertApiErrorResponse(generateLlmMissing.body);

  assertReportGenerateLlmDeferredResponse(generateLlmDeferredFixture);

  const monthsSuccess = handleGetMonths({
    getMonthsApiResponse: () => monthsFixture
  });
  expect(monthsSuccess.status === 200, "Months GET should return 200.");
  assertMonthsApiResponse(monthsSuccess.body);

  const uploadsSuccess = handleGetUploads({
    getUploadsApiResponse: () => uploadsFixture
  });
  expect(uploadsSuccess.status === 200, "Uploads GET should return 200.");
  assertUploadsApiResponse(uploadsSuccess.body);

  const missingFile = await handlePostUpload(null, {
    ingestUploadedWorkbook: async () => {
      throw new Error("should not run");
    }
  });
  expect(missingFile.status === 400, "Missing upload file should return 400.");
  assertUploadPostErrorResponse(missingFile.body);

  const invalidFile = new File(["bad"], "invalid.txt", { type: "text/plain" });
  const invalidUpload = await handlePostUpload(invalidFile, {
    ingestUploadedWorkbook: async () => {
      throw new Error("should not run");
    }
  });
  expect(invalidUpload.status === 400, "Invalid upload extension should return 400.");
  assertUploadPostErrorResponse(invalidUpload.body);

  const validFile = new File(["fake"], "PL_2026_03.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const uploadSuccess = await handlePostUpload(validFile, {
    ingestUploadedWorkbook: async () =>
      ({
        workbookId: "wb_123",
        monthCount: 4,
        warnings: 0,
        savedPath: "storage/uploads/1710000000_file.xlsx"
      })
  });
  expect(uploadSuccess.status === 200, "Valid upload should return 200.");
  assertUploadPostSuccessResponse(uploadSuccess.body);

  console.log("API contract checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
