import { notFound } from "next/navigation";
import { getMonthlyFact, getSimilarMonths } from "@/lib/repository";
import { formatCurrencyCompact, formatPercent } from "@/lib/format";

type PageProps = {
  params: Promise<{ month: string }>;
};

export default async function ComparePage({ params }: PageProps) {
  const { month } = await params;
  const target = getMonthlyFact(month);

  if (!target) {
    notFound();
  }

  const similar = getSimilarMonths(month, 3);

  return (
    <main className="page-grid">
      <section className="hero-panel">
        <div className="eyebrow">Similar Revenue Analysis</div>
        <h1 className="page-title">{month} vs Similar Months</h1>
        <p className="hero-copy">
          Similar-month matching is based on revenue distance so the comparison
          focuses on periods with the closest operating scale.
        </p>
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>Comparison Table</h2>
            <p className="section-copy">
              Target month versus the three nearest revenue peers.
            </p>
          </div>
        </div>
        {similar.length === 0 ? (
          <div className="empty-state">
            <div>
              <h3>No similar months available yet.</h3>
              <p className="muted">
                Upload additional months to unlock peer comparisons.
              </p>
            </div>
          </div>
        ) : (
          <div className="table-shell">
            <table>
              <thead>
                <tr>
                  <th>Metric</th>
                  <th>{month}</th>
                  {similar.map((item) => (
                    <th key={item.monthKey}>{item.monthKey}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Revenue</td>
                  <td>{formatCurrencyCompact(target.sales_total)}</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_sales`}>
                      {formatCurrencyCompact(item.salesTotal)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Operating profit</td>
                  <td>{formatCurrencyCompact(target.operating_profit)}</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_profit`}>
                      {formatCurrencyCompact(item.operatingProfit)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Operating margin</td>
                  <td>{formatPercent(target.operating_margin)}</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_margin`}>
                      {formatPercent(item.operatingMargin)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Variable cost ratio</td>
                  <td>{formatPercent(target.variable_cost_ratio)}</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_vc`}>
                      {formatPercent(item.variableCostRatio)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Fixed cost burden</td>
                  <td>{formatPercent(target.fixed_cost_ratio)}</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_fc`}>
                      {formatPercent(item.fixedCostRatio)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td>Revenue gap</td>
                  <td>-</td>
                  {similar.map((item) => (
                    <td key={`${item.monthKey}_gap`}>
                      {formatPercent(item.salesGapPct)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
