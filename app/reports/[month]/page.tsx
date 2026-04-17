import Link from "next/link";
import { notFound } from "next/navigation";
import { getMonthlyAlerts, getMonthlyFact } from "@/lib/repository";
import { formatCurrencyCompact, formatPercent } from "@/lib/format";

type PageProps = {
  params: Promise<{ month: string }>;
};

export default async function ReportPage({ params }: PageProps) {
  const { month } = await params;
  const fact = getMonthlyFact(month);

  if (!fact) {
    notFound();
  }

  const alerts = getMonthlyAlerts(month);

  return (
    <main className="page-grid">
      <section className="hero-panel">
        <div className="hero-grid">
          <div>
            <div className="eyebrow">Executive Summary</div>
            <h1 className="page-title">{month} Monthly Report</h1>
            <p className="hero-copy">
              Revenue of {formatCurrencyCompact(fact.sales_total)} anchors this
              executive page. The screen leads with the decision-level KPIs,
              then highlights the strongest rule-based risk signals.
            </p>
            <div className="hero-actions">
              <Link className="button" href={`/compare/${month}`}>
                Compare similar months
              </Link>
              <Link className="button-secondary" href="/uploads">
                Upload another workbook
              </Link>
            </div>
          </div>

          <div className="summary-card">
            <div className="summary-label">This Month in One Line</div>
            <div className="summary-value">{formatPercent(fact.operating_margin)}</div>
            <div className="summary-foot">
              Operating margin is the lead signal for overall profitability and
              cost discipline.
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>KPI Snapshot</h2>
            <p className="section-copy">The five numbers executives should see first.</p>
          </div>
        </div>
        <div className="kpi-grid">
          <div className="stat-card">
            <div className="stat-label">Revenue</div>
            <div className="stat-value">{formatCurrencyCompact(fact.sales_total)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Operating profit</div>
            <div className="stat-value">{formatCurrencyCompact(fact.operating_profit)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Operating margin</div>
            <div className="stat-value">{formatPercent(fact.operating_margin)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Variable cost ratio</div>
            <div className="stat-value">{formatPercent(fact.variable_cost_ratio)}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Fixed cost burden</div>
            <div className="stat-value">{formatPercent(fact.fixed_cost_ratio)}</div>
          </div>
        </div>
      </section>

      <div className="split-grid">
        <section className="panel">
          <div className="section-header">
            <div>
              <h3>Risk Signals</h3>
              <p className="section-copy">Rule-based issues generated from the normalized facts.</p>
            </div>
          </div>
          <div className="alerts">
            {alerts.length === 0 ? (
              <div className="alert-item">
                <strong>No material alerts.</strong>
                <span className="muted">No rule-based risks were triggered for this month.</span>
              </div>
            ) : (
              alerts.map((alert, index) => (
                <div key={`${alert.rule_code}_${index}`} className="alert-item">
                  <div className="alert-meta">
                    <span
                      className={`badge ${
                        alert.priority === "high"
                          ? "badge-high"
                          : alert.priority === "medium"
                            ? "badge-medium"
                            : "badge-watch"
                      }`}
                    >
                      {alert.priority.toUpperCase()}
                    </span>
                    <span className="code">{alert.rule_code}</span>
                  </div>
                  <strong>{alert.description}</strong>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="panel">
          <div className="section-header">
            <div>
              <h3>Interpretation Frame</h3>
              <p className="section-copy">Structured inputs that the LLM summary layer can reuse.</p>
            </div>
          </div>
          <div className="list">
            <div className="list-item">
              <strong>Contribution margin ratio</strong>
              <span className="muted">{formatPercent(fact.contribution_margin_ratio)}</span>
            </div>
            <div className="list-item">
              <strong>BEP sales</strong>
              <span className="muted">{formatCurrencyCompact(fact.bep_sales)}</span>
            </div>
            <div className="list-item">
              <strong>Safety margin</strong>
              <span className="muted">{formatPercent(fact.safety_margin)}</span>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
