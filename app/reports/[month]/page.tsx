import { redirect } from "next/navigation";

type PageProps = {
  params: Promise<{ month: string }>;
};

export default async function ReportPage({ params }: PageProps) {
  const { month } = await params;
  redirect(`/?month=${month}`);
}
