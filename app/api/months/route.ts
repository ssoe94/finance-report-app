import { NextResponse } from "next/server";
import { handleGetMonths } from "@/lib/services/api-handlers";

export async function GET() {
  const result = handleGetMonths();
  return NextResponse.json(result.body, { status: result.status });
}
