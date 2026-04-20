import { redirect } from "next/navigation";

type PageProps = {
  params: Promise<{ month: string }>;
};

export default async function ComparePage({ params }: PageProps) {
  const { month } = await params;
  redirect(`/?month=${month}`);
}
