"use client";

import { startTransition, useState } from "react";

type UploadResponse = {
  ok: boolean;
  workbookId?: string;
  monthCount?: number;
  warnings?: number;
  message?: string;
};

export function UploadForm() {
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
          error instanceof Error ? error.message : "Upload request failed."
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
          {pending ? "Parsing workbook..." : "Upload and parse"}
        </button>
      </form>

      {result ? (
        <div className="upload-item">
          <strong>{result.ok ? "Upload completed" : "Upload failed"}</strong>
          <div className="inline-meta">
            {result.ok ? (
              <>
                <span className="badge badge-watch">
                  workbook {result.workbookId}
                </span>
                <span>{result.monthCount} month facts</span>
                <span>{result.warnings} warnings</span>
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
