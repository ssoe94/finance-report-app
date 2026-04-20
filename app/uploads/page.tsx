import { UploadForm } from "@/components/upload-form";
import { formatUploadStatus, pick } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n-server";
import { getRecentUploadHistory } from "@/lib/repository";

export default async function UploadsPage() {
  const locale = await getRequestLocale();
  const history = getRecentUploadHistory(20);

  return (
    <main className="page-grid">
      <section className="hero-panel">
        <div className="eyebrow">{pick(locale, { ko: "업로드", zh: "上传" })}</div>
        <h1 className="page-title">
          {pick(locale, {
            ko: "손익 파일 업로드 흐름",
            zh: "损益文件上传流程"
          })}
        </h1>
        <p className="hero-copy">
          {pick(locale, {
            ko: "월별 손익 파일을 올리면 PowerShell 파서가 이를 월별 fact로 정규화하여 SQLite에 저장하고, 대시보드에서 바로 조회할 수 있게 만듭니다.",
            zh: "上传月度损益文件后，PowerShell 解析器会将其标准化为月度事实数据，存入 SQLite，并立即在仪表盘中可见。"
          })}
        </p>
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>{pick(locale, { ko: "파일 업로드", zh: "上传文件" })}</h2>
            <p className="section-copy">
              {pick(locale, {
                ko: "현재는 한 번에 `.xlsx` 파일 하나씩 업로드하며, 메인 합계 시트를 읽어 정규화된 월별 레코드로 적재합니다.",
                zh: "当前版本一次支持上传一个 `.xlsx` 文件，并读取主汇总工作表生成标准化月度记录。"
              })}
            </p>
          </div>
        </div>

        <UploadForm locale={locale} />
      </section>

      <section className="panel">
        <div className="section-header">
          <div>
            <h2>{pick(locale, { ko: "최근 업로드", zh: "最近上传" })}</h2>
            <p className="section-copy">
              {pick(locale, {
                ko: "파서 실행 기록과 업로드 이력을 보여줍니다.",
                zh: "显示解析器执行记录与上传历史。"
              })}
            </p>
          </div>
        </div>
        <div className="timeline">
          {history.length === 0 ? (
            <div className="upload-item">
              <strong>{pick(locale, { ko: "업로드 이력 없음", zh: "暂无上传记录" })}</strong>
              <span className="muted">
                {pick(locale, {
                  ko: "첫 업로드를 실행하면 이 영역이 채워집니다.",
                  zh: "完成首次上传后这里会显示记录。"
                })}
              </span>
            </div>
          ) : (
            history.map((item) => (
              <div key={item.id} className="upload-item">
                <strong>{item.sourceFileName}</strong>
                <div className="inline-meta">
                  <span className="badge badge-watch">
                    {formatUploadStatus(locale, item.status)}
                  </span>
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
