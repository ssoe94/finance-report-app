import { NextResponse } from "next/server";
import { handleGetUploads, handlePostUpload } from "@/lib/services/api-handlers";

export async function GET() {
  const result = handleGetUploads();
  return NextResponse.json(result.body, { status: result.status });
}

export async function POST(request: Request) {
  const formData = await request.formData();
  const file = formData.get("file");
  const result = await handlePostUpload(file instanceof File ? file : null);
  return NextResponse.json(result.body, { status: result.status });
}
