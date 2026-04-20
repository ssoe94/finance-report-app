import type {
  ApiErrorResponse,
  CompareApiResponse,
  MonthsApiResponse,
  ReportGenerateLlmDeferredResponse,
  ReportGenerateApiResponse,
  ReportApiResponse,
  UploadPostErrorResponse,
  UploadPostSuccessResponse,
  UploadsApiResponse
} from "./api";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNullableNumber(value: unknown) {
  return value === null || typeof value === "number";
}

export function assertApiErrorResponse(value: unknown): asserts value is ApiErrorResponse {
  assert(isObject(value), "API error response must be an object.");
  assert(typeof value.message === "string", "API error response must contain message.");
}

export function assertReportApiResponse(value: unknown): asserts value is ReportApiResponse {
  assert(isObject(value), "Report response must be an object.");
  assert(typeof value.monthKey === "string", "Report response must contain monthKey.");
  assert(typeof value.entityCode === "string", "Report response must contain entityCode.");
  assert(typeof value.status === "string", "Report response must contain status.");
  assert(typeof value.available === "boolean", "Report response must contain available.");
  assert(isObject(value.snapshot), "Report response must contain snapshot object.");
  assert(isObject(value.fact), "Report response must contain fact object.");
  assert(Array.isArray(value.alerts), "Report response must contain alerts array.");
  assert(Array.isArray(value.similarMonths), "Report response must contain similarMonths array.");
  assert("previousMonthFact" in value, "Report response must contain previousMonthFact.");
  assert("sameMonthLastYearFact" in value, "Report response must contain sameMonthLastYearFact.");
  assert(isObject(value.mom), "Report response must contain mom object.");
  assert(isObject(value.yoy), "Report response must contain yoy object.");
  assert(
    value.reportSnapshot === null || isObject(value.reportSnapshot),
    "Report response must contain nullable reportSnapshot."
  );
  assert(
    isNullableNumber(value.fact.salesTotal),
    "Report fact must contain nullable salesTotal."
  );
  assert(
    isNullableNumber(value.fact.operatingProfit),
    "Report fact must contain nullable operatingProfit."
  );
  assert(
    isNullableNumber(value.fact.operatingMargin),
    "Report fact must contain nullable operatingMargin."
  );
  assert(
    isNullableNumber(value.fact.variableCostRatio),
    "Report fact must contain nullable variableCostRatio."
  );
  assert(
    isNullableNumber(value.fact.fixedCostRatio),
    "Report fact must contain nullable fixedCostRatio."
  );
  assert(
    isNullableNumber(value.mom.salesDelta),
    "Report mom must contain nullable salesDelta."
  );
  assert(
    isNullableNumber(value.yoy.salesDelta),
    "Report yoy must contain nullable salesDelta."
  );
}

export function assertCompareApiResponse(value: unknown): asserts value is CompareApiResponse {
  assert(isObject(value), "Compare response must be an object.");
  assert(typeof value.monthKey === "string", "Compare response must contain monthKey.");
  assert(typeof value.entityCode === "string", "Compare response must contain entityCode.");
  assert(isObject(value.target), "Compare response must contain target object.");
  assert(Array.isArray(value.matches), "Compare response must contain matches array.");
  assert(
    Array.isArray(value.rawComparison),
    "Compare response must contain rawComparison array."
  );
  assert(
    isNullableNumber(value.target.salesTotal),
    "Compare target must contain nullable salesTotal."
  );
  assert(
    isNullableNumber(value.target.operatingProfit),
    "Compare target must contain nullable operatingProfit."
  );
  assert(
    isNullableNumber(value.target.operatingMargin),
    "Compare target must contain nullable operatingMargin."
  );
}

export function assertReportGenerateApiResponse(
  value: unknown
): asserts value is ReportGenerateApiResponse {
  assert(isObject(value), "Report generate response must be an object.");
  assert(value.ok === true, "Report generate response must have ok=true.");
  assert(typeof value.generated === "boolean", "Report generate response must contain generated.");
  assert(typeof value.monthKey === "string", "Report generate response must contain monthKey.");
  assert(typeof value.entityCode === "string", "Report generate response must contain entityCode.");
  assert(isObject(value.reportSnapshot), "Report generate response must contain reportSnapshot object.");
  assert(isObject(value.executiveSummary), "Report generate response must contain executiveSummary object.");
  assert(
    Array.isArray(value.executiveSummary.kpiCallouts),
    "Executive summary must contain kpiCallouts array."
  );
  assert(
    Array.isArray(value.executiveSummary.sections),
    "Executive summary must contain sections array."
  );
  assert(
    Array.isArray(value.executiveSummary.actions),
    "Executive summary must contain actions array."
  );
}

export function assertReportGenerateLlmDeferredResponse(
  value: unknown
): asserts value is ReportGenerateLlmDeferredResponse {
  assert(isObject(value), "Report LLM generate response must be an object.");
  assert(value.ok === false, "Report LLM generate response must have ok=false.");
  assert(typeof value.monthKey === "string", "Report LLM generate response must contain monthKey.");
  assert(typeof value.entityCode === "string", "Report LLM generate response must contain entityCode.");
  assert(value.status === "deferred", "Report LLM generate response must contain deferred status.");
  assert(
    value.blockedBy === "llm_server_not_configured",
    "Report LLM generate response must contain blockedBy."
  );
  assert(value.provider === null, "Report LLM generate response must contain provider=null.");
  assert(typeof value.message === "string", "Report LLM generate response must contain message.");
}

export function assertMonthsApiResponse(value: unknown): asserts value is MonthsApiResponse {
  assert(isObject(value), "Months response must be an object.");
  assert(Array.isArray(value.months), "Months response must contain months array.");
  for (const month of value.months) {
    assert(typeof month.monthKey === "string", "Month entry must contain monthKey.");
    assert(typeof month.available === "boolean", "Month entry must contain available.");
    assert(typeof month.hasAlert === "boolean", "Month entry must contain hasAlert.");
    assert(isNullableNumber(month.salesTotal), "Month entry must contain nullable salesTotal.");
    assert(
      isNullableNumber(month.operatingProfit),
      "Month entry must contain nullable operatingProfit."
    );
    assert(
      isNullableNumber(month.operatingMargin),
      "Month entry must contain nullable operatingMargin."
    );
  }
}

export function assertUploadsApiResponse(value: unknown): asserts value is UploadsApiResponse {
  assert(isObject(value), "Uploads response must be an object.");
  assert(Array.isArray(value.uploads), "Uploads response must contain uploads array.");
}

export function assertUploadPostSuccessResponse(
  value: unknown
): asserts value is UploadPostSuccessResponse {
  assert(isObject(value), "Upload POST success response must be an object.");
  assert(value.ok === true, "Upload POST success response must have ok=true.");
  assert(typeof value.workbookId === "string", "Upload POST success must contain workbookId.");
  assert(typeof value.monthCount === "number", "Upload POST success must contain monthCount.");
  assert(typeof value.warnings === "number", "Upload POST success must contain warnings.");
  assert(typeof value.savedPath === "string", "Upload POST success must contain savedPath.");
}

export function assertUploadPostErrorResponse(
  value: unknown
): asserts value is UploadPostErrorResponse {
  assert(isObject(value), "Upload POST error response must be an object.");
  assert(value.ok === false, "Upload POST error response must have ok=false.");
  assert(typeof value.message === "string", "Upload POST error response must contain message.");
}

export function assertNullableReportFieldsForContract(value: unknown) {
  assertReportApiResponse(value);
  assert(
    value.previousMonthFact === null || isObject(value.previousMonthFact),
    "previousMonthFact must be object or null."
  );
  assert(
    value.sameMonthLastYearFact === null || isObject(value.sameMonthLastYearFact),
    "sameMonthLastYearFact must be object or null."
  );
  assert(
    value.reportSnapshot === null || isObject(value.reportSnapshot),
    "reportSnapshot must be object or null."
  );
}

export function assertCompareMetricPayload(value: unknown) {
  assertCompareApiResponse(value);
  for (const group of value.rawComparison) {
    assert(typeof group.matchMonthKey === "string", "rawComparison item must contain matchMonthKey.");
    assert(typeof group.entityCode === "string", "rawComparison item must contain entityCode.");
    assert(Array.isArray(group.metrics), "rawComparison item must contain metrics array.");

    for (const metric of group.metrics) {
      assert(typeof metric.metricKey === "string", "raw metric must contain metricKey.");
      assert(typeof metric.sourceLabel === "string", "raw metric must contain sourceLabel.");
      assert(typeof metric.tagClass === "string", "raw metric must contain tagClass.");
      assert(isNullableNumber(metric.targetAmountValue), "targetAmountValue must be nullable number.");
      assert(isNullableNumber(metric.matchAmountValue), "matchAmountValue must be nullable number.");
      assert(isNullableNumber(metric.deltaAmountValue), "deltaAmountValue must be nullable number.");
      assert(isNullableNumber(metric.targetRatioValue), "targetRatioValue must be nullable number.");
      assert(isNullableNumber(metric.matchRatioValue), "matchRatioValue must be nullable number.");
      assert(isNullableNumber(metric.deltaRatioValue), "deltaRatioValue must be nullable number.");
    }
  }
}

export function assertIsoLikeUploadEntries(value: unknown) {
  assertUploadsApiResponse(value);
  for (const upload of value.uploads) {
    assert(typeof upload.id === "string", "Upload history entry must contain id.");
    assert(typeof upload.sourceFileName === "string", "Upload history entry must contain sourceFileName.");
    assert(typeof upload.status === "string", "Upload history entry must contain status.");
    assert(typeof upload.uploadedAt === "string", "Upload history entry must contain uploadedAt.");
    assert(typeof upload.parserVersion === "string", "Upload history entry must contain parserVersion.");
  }
}
