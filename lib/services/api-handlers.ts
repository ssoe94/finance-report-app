import { getMonthsApiResponse, getUploadsApiResponse, toUploadPostSuccessResponse } from "./basic-api";
import { isValidMonthKey } from "../month";
import { getCompareApiResponse, getReportApiResponse } from "./report-api";
import { generateExecutiveSummary } from "./executive-summary";
import { ingestUploadedWorkbook } from "../server/parser";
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
} from "../contracts/api";

type HandlerResult<T> = {
  status: number;
  body: T | ApiErrorResponse | UploadPostErrorResponse;
};

export function handleGetReportMonth(
  month: string,
  deps: {
    isValidMonthKey: typeof isValidMonthKey;
    getReportApiResponse: typeof getReportApiResponse;
  } = {
    isValidMonthKey,
    getReportApiResponse
  }
): HandlerResult<ReportApiResponse> {
  if (!deps.isValidMonthKey(month)) {
    return {
      status: 400,
      body: { message: "Invalid month parameter. Expected YYYY-MM." }
    };
  }

  const response = deps.getReportApiResponse(month);
  if (!response) {
    return {
      status: 404,
      body: { message: `Report not found for ${month}` }
    };
  }

  return {
    status: 200,
    body: response
  };
}

export function handleGetCompareMonth(
  month: string,
  deps: {
    isValidMonthKey: typeof isValidMonthKey;
    getCompareApiResponse: typeof getCompareApiResponse;
  } = {
    isValidMonthKey,
    getCompareApiResponse
  }
): HandlerResult<CompareApiResponse> {
  if (!deps.isValidMonthKey(month)) {
    return {
      status: 400,
      body: { message: "Invalid month parameter. Expected YYYY-MM." }
    };
  }

  const response = deps.getCompareApiResponse(month);
  if (!response) {
    return {
      status: 404,
      body: { message: `Comparison data not found for ${month}` }
    };
  }

  return {
    status: 200,
    body: response
  };
}

export function handlePostGenerateReport(
  month: string,
  deps: {
    isValidMonthKey: typeof isValidMonthKey;
    generateExecutiveSummary: typeof generateExecutiveSummary;
  } = {
    isValidMonthKey,
    generateExecutiveSummary
  }
): HandlerResult<ReportGenerateApiResponse> {
  if (!deps.isValidMonthKey(month)) {
    return {
      status: 400,
      body: { message: "Invalid month parameter. Expected YYYY-MM." }
    };
  }

  const response = deps.generateExecutiveSummary(month);
  if (!response) {
    return {
      status: 404,
      body: { message: `Report not found for ${month}` }
    };
  }

  return {
    status: 200,
    body: response
  };
}

export function handlePostGenerateLlmReport(
  month: string,
  deps: {
    isValidMonthKey: typeof isValidMonthKey;
    getReportApiResponse: typeof getReportApiResponse;
  } = {
    isValidMonthKey,
    getReportApiResponse
  }
): HandlerResult<ReportGenerateLlmDeferredResponse> {
  if (!deps.isValidMonthKey(month)) {
    return {
      status: 400,
      body: { message: "Invalid month parameter. Expected YYYY-MM." }
    };
  }

  const report = deps.getReportApiResponse(month);
  if (!report) {
    return {
      status: 404,
      body: { message: `Report not found for ${month}` }
    };
  }

  return {
    status: 501,
    body: {
      ok: false,
      monthKey: month,
      entityCode: report.entityCode,
      status: "deferred",
      blockedBy: "llm_server_not_configured",
      provider: null,
      message:
        "LLM executive summary generation is deferred until the dedicated LLM server is configured."
    }
  };
}

export function handleGetMonths(
  deps: {
    getMonthsApiResponse: typeof getMonthsApiResponse;
  } = {
    getMonthsApiResponse
  }
): HandlerResult<MonthsApiResponse> {
  return {
    status: 200,
    body: deps.getMonthsApiResponse()
  };
}

export function handleGetUploads(
  deps: {
    getUploadsApiResponse: typeof getUploadsApiResponse;
  } = {
    getUploadsApiResponse
  }
): HandlerResult<UploadsApiResponse> {
  return {
    status: 200,
    body: deps.getUploadsApiResponse(20)
  };
}

export async function handlePostUpload(
  file: File | null,
  deps: {
    ingestUploadedWorkbook: typeof ingestUploadedWorkbook;
  } = {
    ingestUploadedWorkbook
  }
): Promise<HandlerResult<UploadPostSuccessResponse>> {
  if (!(file instanceof File)) {
    return {
      status: 400,
      body: { ok: false, message: "The multipart field `file` is required." }
    };
  }

  if (!file.name.toLowerCase().endsWith(".xlsx")) {
    return {
      status: 400,
      body: { ok: false, message: "Only .xlsx files are supported." }
    };
  }

  try {
    const result = await deps.ingestUploadedWorkbook(file);
    return {
      status: 200,
      body: toUploadPostSuccessResponse(result)
    };
  } catch (error) {
    return {
      status: 500,
      body: {
        ok: false,
        message:
          error instanceof Error ? error.message : "Failed to ingest workbook."
      }
    };
  }
}
