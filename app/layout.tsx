import type { Metadata } from "next";
import Link from "next/link";
import { DM_Sans, JetBrains_Mono } from "next/font/google";
import { LanguageSelector } from "@/components/language-selector";
import { pick } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/i18n-server";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body"
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono"
});

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();

  return {
    title: pick(locale, {
      ko: "손익 리포트 센터",
      zh: "损益报告中心"
    }),
    description: pick(locale, {
      ko: "월별 경영 요약 워크스페이스",
      zh: "月度经营摘要工作台"
    })
  };
}

export default async function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  const locale = await getRequestLocale();

  const navItems = [
    {
      href: "/",
      label: pick(locale, { ko: "경영 요약", zh: "经营摘要" })
    },
    {
      href: "/uploads",
      label: pick(locale, { ko: "업로드", zh: "上传" })
    }
  ];

  return (
    <html lang={locale}>
      <body className={`${dmSans.variable} ${jetBrainsMono.variable}`}>
        <div className="app-shell">
          <header className="topbar">
            <div className="brand">
              <div className="brand-mark">FR</div>
              <div className="brand-copy">
                <span className="brand-title">
                  {pick(locale, {
                    ko: "손익 리포트 센터",
                    zh: "损益报告中心"
                  })}
                </span>
                <span className="brand-subtitle">
                  {pick(locale, {
                    ko: "월별 경영 요약 워크스페이스",
                    zh: "月度经营摘要工作台"
                  })}
                </span>
              </div>
            </div>

            <div className="topbar-actions">
              <nav className="nav">
                {navItems.map((item) => (
                  <Link key={item.href} href={item.href}>
                    {item.label}
                  </Link>
                ))}
              </nav>
              <LanguageSelector locale={locale} />
            </div>
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
