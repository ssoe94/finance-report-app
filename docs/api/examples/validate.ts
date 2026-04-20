import fs from "node:fs";
import path from "node:path";
import {
  assertApiErrorResponse,
  assertCompareApiResponse,
  assertCompareMetricPayload,
  assertMonthsApiResponse,
  assertReportGenerateLlmDeferredResponse,
  assertNullableReportFieldsForContract,
  assertReportGenerateApiResponse,
  assertReportApiResponse,
  assertUploadsApiResponse
} from "../../../lib/contracts/assertions";

function readFixture(fileName: string) {
  const filePath = path.join(__dirname, fileName);
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as unknown;
}

function assertExactKeys(
  value: unknown,
  expectedKeys: string[],
  label: string
): asserts value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }

  const actualKeys = Object.keys(value).sort();
  const sortedExpectedKeys = [...expectedKeys].sort();

  if (actualKeys.length !== sortedExpectedKeys.length) {
    throw new Error(
      `${label} key count mismatch. Expected ${sortedExpectedKeys.join(", ")}, got ${actualKeys.join(", ")}.`
    );
  }

  for (const key of sortedExpectedKeys) {
    if (!actualKeys.includes(key)) {
      throw new Error(`${label} is missing required key: ${key}.`);
    }
  }
}

function validateReportSuccess() {
  const payload = readFixture("reports-2026-03.success.json");
  assertReportApiResponse(payload);
  assertNullableReportFieldsForContract(payload);
  assertExactKeys(
    payload,
    [
      "monthKey",
      "entityCode",
      "status",
      "available",
      "snapshot",
      "fact",
      "previousMonthFact",
      "sameMonthLastYearFact",
      "mom",
      "yoy",
      "alerts",
      "similarMonths",
      "reportSnapshot"
    ],
    "reports-2026-03.success.json"
  );
}

function validateReportErrors() {
  const invalidPayload = readFixture("reports-invalid-month.400.json");
  const missingPayload = readFixture("reports-not-found.404.json");
  assertApiErrorResponse(invalidPayload);
  assertApiErrorResponse(missingPayload);
  assertExactKeys(invalidPayload, ["message"], "reports-invalid-month.400.json");
  assertExactKeys(missingPayload, ["message"], "reports-not-found.404.json");
}

function validateCompareSuccess() {
  const payload = readFixture("compare-2026-03.success.json");
  assertCompareApiResponse(payload);
  assertCompareMetricPayload(payload);
  assertExactKeys(
    payload,
    ["monthKey", "entityCode", "target", "matches", "rawComparison"],
    "compare-2026-03.success.json"
  );
}

function validateCompareErrors() {
  const invalidPayload = readFixture("compare-invalid-month.400.json");
  const missingPayload = readFixture("compare-not-found.404.json");
  assertApiErrorResponse(invalidPayload);
  assertApiErrorResponse(missingPayload);
  assertExactKeys(invalidPayload, ["message"], "compare-invalid-month.400.json");
  assertExactKeys(missingPayload, ["message"], "compare-not-found.404.json");
}

function validateGenerateReport() {
  const successPayload = readFixture("reports-generate-2026-03.success.json");
  const invalidPayload = readFixture("reports-generate-invalid-month.400.json");
  const missingPayload = readFixture("reports-generate-not-found.404.json");

  assertReportGenerateApiResponse(successPayload);
  assertApiErrorResponse(invalidPayload);
  assertApiErrorResponse(missingPayload);

  assertExactKeys(
    successPayload,
    ["ok", "generated", "monthKey", "entityCode", "reportSnapshot", "executiveSummary"],
    "reports-generate-2026-03.success.json"
  );
  assertExactKeys(
    invalidPayload,
    ["message"],
    "reports-generate-invalid-month.400.json"
  );
  assertExactKeys(
    missingPayload,
    ["message"],
    "reports-generate-not-found.404.json"
  );
}

function validateGenerateLlmReport() {
  const deferredPayload = readFixture("reports-generate-llm.deferred.501.json");
  const invalidPayload = readFixture("reports-generate-llm-invalid-month.400.json");
  const missingPayload = readFixture("reports-generate-llm-not-found.404.json");

  assertReportGenerateLlmDeferredResponse(deferredPayload);
  assertApiErrorResponse(invalidPayload);
  assertApiErrorResponse(missingPayload);

  assertExactKeys(
    deferredPayload,
    ["ok", "monthKey", "entityCode", "status", "blockedBy", "provider", "message"],
    "reports-generate-llm.deferred.501.json"
  );
  assertExactKeys(
    invalidPayload,
    ["message"],
    "reports-generate-llm-invalid-month.400.json"
  );
  assertExactKeys(
    missingPayload,
    ["message"],
    "reports-generate-llm-not-found.404.json"
  );
}

function validateMonths() {
  const payload = readFixture("months.success.json");
  assertMonthsApiResponse(payload);
  assertExactKeys(payload, ["months"], "months.success.json");
}

function validateUploads() {
  const payload = readFixture("uploads.success.json");
  assertUploadsApiResponse(payload);
  assertExactKeys(payload, ["uploads"], "uploads.success.json");
}

function main() {
  validateReportSuccess();
  validateReportErrors();
  validateCompareSuccess();
  validateCompareErrors();
  validateGenerateReport();
  validateGenerateLlmReport();
  validateMonths();
  validateUploads();

  console.log("API example fixture validation passed.");
}

main();
