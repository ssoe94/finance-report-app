"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Locale } from "@/lib/i18n";

const options: Array<{ value: Locale; label: string }> = [
  { value: "ko", label: "한국어" },
  { value: "zh", label: "中文" }
];

export function LanguageSelector({ locale }: { locale: Locale }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  async function handleSelect(nextLocale: Locale) {
    if (nextLocale === locale) {
      return;
    }

    await fetch("/api/preferences/locale", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ locale: nextLocale })
    });

    startTransition(() => {
      router.refresh();
    });
  }

  return (
    <div className="language-selector" aria-label="language selector">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={`language-chip ${
            option.value === locale ? "language-chip-active" : ""
          }`}
          onClick={() => handleSelect(option.value)}
          disabled={pending && option.value !== locale}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
