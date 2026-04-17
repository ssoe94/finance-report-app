import Link from "next/link";
import {
  getAvailableMonths,
  getDashboardAlerts,
  getRecentUploadHistory
} from "@/lib/repository";
import { formatCurrencyCompact, formatPercent } from "@/lib/format";

export default function DashboardPage() {
  const months = getAvailableMonths();
  const alerts = getDashboardAlerts(6);
  const uploads = getRecentUploadHistory(6);
  const latest = months[0];

  return (
    <main className="page-grid">
      <section className="hero-panel">
        <div className="hero-grid">
          <div>
            <div className="eyebrow">Executive Finance Workspace</div>
            <h1 className="hero-title">
              Monthly P&amp;L, reduced to the decisions that matter.
            </h1>
            <p className="hero-copy">
              Normalize uploaded P&amp;L workbooks into a compact operating view
              that executives can scan in seconds, then drill into a monthly
              report or a similar-month comparison.
            </p>
            <div className="hero-actions">
              <Link
                className="button"
                href={latest ? `/reports/${latest.monthKey}` : "/uploads"}
              >
                {latest ? `Open ${latest.monthKey} report` : "Upload first workbook"}
              </Link>
              <Link className="button-secondary" href="/uploads">
                Manage uploads
              </Link>
            </div>
          </div>

          <div className="summary-card">
            <div className="summary-label">Latest Month</div>
            <div className="summary-value">{latest?.monthKey ?? "-"}</div>
            <div className="summary-foot">
              Revenue {latest ? formatCurrencyCompact(latest.salesTotal) : "-"} | Margin{" "}
              {latest ? formatPercent(latest.operatingMargin) : "-"}
            </div>
          </div>
        </div>
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2 className="page-title">Available Months</h2>
            <p className="section-copy">
              Only months that passed parsing and carry usable sales data are
              surfaced here.
            </p>
          </div>
        </div>

        {months.length === 0 ? (
          <div className="empty-state">
            <div>
              <h3>No monthly facts yet.</h3>
              <p className="muted">Upload a workbook to activate the dashboard.</p>
            </div>
          </div>
        ) : (
          <div className="kpi-grid">
            {months.slice(0, 10).map((month) => (
              <Link key={month.monthKey} className="stat-card" href={`/reports/${month.monthKey}`}>
                <div className="stat-label">{month.monthKey}</div>
                <div className="stat-value">{formatCurrencyCompact(month.salesTotal)}</div>
                <div className="stat-note">
                  Operating margin {formatPercent(month.operatingMargin)}
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="split-grid">
        <section className="panel">
          <div className="section-header">
            <div>
              <h3>Open Alerts</h3>
              <p className="section-copy">Rule-based risk signals ordered by priority.</p>
            </div>
          </div>
          <div className="alerts">
            {alerts.length === 0 ? (
              <div className="alert-item">
                <strong>No active alerts.</strong>
                <span className="muted">New alerts appear here after workbook ingestion.</span>
              </div>
            ) : (
              alerts.map((alert, index) => (
                <div key={`${alert.monthKey}_${index}`} className="alert-item">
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
                    <span>{alert.monthKey}</span>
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
              <h3>Upload Timeline</h3>
              <p className="section-copy">Recent ingestion history and parser status.</p>
            </div>
          </div>
          <div className="timeline">
            {uploads.length === 0 ? (
              <div className="upload-item">
                <strong>No upload history.</strong>
                <span className="muted">The first parsed workbook will appear here.</span>
              </div>
            ) : (
              uploads.map((item) => (
                <div key={item.id} className="upload-item">
                  <strong>{item.sourceFileName}</strong>
                  <div className="inline-meta">
                    <span className="badge badge-watch">{item.status}</span>
                    <span>{new Date(item.uploadedAt).toLocaleString("ko-KR")}</span>
                    <span className="code">{item.parserVersion}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
