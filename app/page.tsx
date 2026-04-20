import { ExecutiveSummaryView } from "@/components/executive-summary-view";
import { pick } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n-server";
import { getAvailableMonths } from "@/lib/repository";

type DashboardPageProps = {
  searchParams?: Promise<{ month?: string }>;
};

export default async function DashboardPage({ searchParams }: DashboardPageProps) {
  const locale = await getRequestLocale();
  const months = getAvailableMonths();
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const selectedMonth = resolvedSearchParams?.month;
  const fallbackMonth = months[0]?.monthKey;
  const activeMonth =
    selectedMonth && months.some((item) => item.monthKey === selectedMonth)
      ? selectedMonth
      : fallbackMonth;

  if (!activeMonth) {
    return (
      <main className="page-grid">
        <section className="panel empty-state">
          <div>
            <h3>
              {pick(locale, {
                ko: "업로드된 월별 데이터가 없습니다.",
                zh: "当前没有已上传的月度数据。"
              })}
            </h3>
            <p className="muted">
              {pick(locale, {
                ko: "먼저 손익 파일을 업로드하면 경영 요약이 생성됩니다.",
                zh: "请先上传损益文件，随后系统会生成经营摘要。"
              })}
            </p>
          </div>
        </section>
      </main>
    );
  }

  return <ExecutiveSummaryView month={activeMonth} />;
}
