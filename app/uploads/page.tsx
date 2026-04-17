import { getRecentUploadHistory } from "@/lib/repository";
import { UploadForm } from "@/components/upload-form";

export default function UploadsPage() {
  const history = getRecentUploadHistory(20);

  return (
    <main className="page-grid">
      <section className="hero-panel">
        <div className="eyebrow">Ingestion</div>
        <h1 className="page-title">Workbook Upload Flow</h1>
        <p className="hero-copy">
          Upload a monthly workbook and the PowerShell parser will normalize it
          into monthly facts, store it in SQLite, and make it available in the
          dashboard immediately.
        </p>
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>Upload Workbook</h2>
            <p className="section-copy">
              The first pass supports one `.xlsx` file at a time and reads the
              main total sheet into normalized monthly records.
            </p>
          </div>
        </div>

        <UploadForm />
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>Recent Uploads</h2>
            <p className="section-copy">Parser runs and upload history appear here.</p>
          </div>
        </div>
        <div className="timeline">
          {history.length === 0 ? (
            <div className="upload-item">
              <strong>No uploads yet.</strong>
              <span className="muted">Run the first workbook upload to populate this timeline.</span>
            </div>
          ) : (
            history.map((item) => (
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
    </main>
  );
}
