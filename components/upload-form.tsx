"use client";

import { startTransition, useState } from "react";
import { Locale, pick } from "@/lib/i18n";

type UploadResponse = {
  ok: boolean;
  workbookId?: string;
  monthCount?: number;
  warnings?: number;
  message?: string;
};

export function UploadForm({ locale }: { locale: Locale }) {
  const [result, setResult] = useState<UploadResponse | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);
    setPending(true);
    setResult(null);

    try {
      const response = await fetch("/api/uploads", {
        method: "POST",
        body: formData
      });
      const payload = (await response.json()) as UploadResponse;

      startTransition(() => {
        setResult(payload);
      });

      if (payload.ok) {
        form.reset();
      }
    } catch (error) {
      setResult({
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : pick(locale, {
                ko: "업로드 요청 실패",
                zh: "上传请求失败"
              })
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="form-grid">
      <form className="form-grid" onSubmit={handleSubmit}>
        <input
          className="file-input"
          type="file"
          name="file"
          accept=".xlsx"
          required
        />
        <button className="button" type="submit" disabled={pending}>
          {pending
            ? pick(locale, {
                ko: "파일 파싱 중...",
                zh: "正在解析文件..."
              })
            : pick(locale, {
                ko: "업로드 및 파싱",
                zh: "上传并解析"
              })}
        </button>
      </form>

      {result ? (
        <div className="upload-item">
          <strong>
            {result.ok
              ? pick(locale, { ko: "업로드 완료", zh: "上传完成" })
              : pick(locale, { ko: "업로드 실패", zh: "上传失败" })}
          </strong>
          <div className="inline-meta">
            {result.ok ? (
              <>
                <span className="badge badge-watch">
                  {pick(locale, { ko: "파일 ID", zh: "文件 ID" })} {result.workbookId}
                </span>
                <span>
                  {locale === "ko"
                    ? `${result.monthCount}개 월 fact`
                    : `${result.monthCount} 个月份 fact`}
                </span>
                <span>
                  {locale === "ko"
                    ? `${result.warnings}개 경고`
                    : `${result.warnings} 条预警`}
                </span>
              </>
            ) : (
              <span className="badge badge-high">{result.message}</span>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
