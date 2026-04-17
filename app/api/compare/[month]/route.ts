import { NextResponse } from "next/server";
import { handleGetCompareMonth } from "@/lib/services/api-handlers";

type RouteProps = {
  params: Promise<{ month: string }>;
};

export async function GET(_request: Request, { params }: RouteProps) {
  const { month } = await params;
  const result = handleGetCompareMonth(month);
  return NextResponse.json(result.body, { status: result.status });
}
