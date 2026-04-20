import { NextResponse } from "next/server";
import { handlePostGenerateLlmReport } from "@/lib/services/api-handlers";

type RouteProps = {
  params: Promise<{ month: string }>;
};

export async function POST(_request: Request, { params }: RouteProps) {
  const { month } = await params;
  const result = handlePostGenerateLlmReport(month);
  return NextResponse.json(result.body, { status: result.status });
}
