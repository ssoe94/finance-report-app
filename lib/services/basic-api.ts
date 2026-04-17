import { getAvailableMonths, getDashboardAlerts, getRecentUploadHistory } from "../repository";
import { roundAmount, roundRatioDecimal } from "../format";
import type {
  MonthsApiResponse,
  UploadPostSuccessResponse,
  UploadsApiResponse
} from "../contracts/api";

export function getMonthsApiResponse(): MonthsApiResponse {
  const months = getAvailableMonths();
  const alerts = getDashboardAlerts(100);
  const alertMonthSet = new Set(alerts.map((alert) => alert.monthKey));

  return {
    months: months.map((month) => ({
      monthKey: month.monthKey,
      available: Boolean(month.isAvailable),
      hasAlert: alertMonthSet.has(month.monthKey),
      salesTotal: roundAmount(month.salesTotal),
      operatingProfit: roundAmount(month.operatingProfit),
      operatingMargin: roundRatioDecimal(month.operatingMargin)
    }))
  };
}

export function getUploadsApiResponse(limit = 20): UploadsApiResponse {
  return {
    uploads: getRecentUploadHistory(limit)
  };
}

export function toUploadPostSuccessResponse(args: {
  workbookId: string;
  monthCount: number;
  warnings: number;
  savedPath: string;
}): UploadPostSuccessResponse {
  return {
    ok: true,
    workbookId: args.workbookId,
    monthCount: args.monthCount,
    warnings: args.warnings,
    savedPath: args.savedPath
  };
}
