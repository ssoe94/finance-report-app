import type { Metadata } from "next";
import Link from "next/link";
import { DM_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body"
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono"
});

export const metadata: Metadata = {
  title: "Finance Report Console",
  description: "Executive summary workspace for monthly P&L reporting."
};

const navItems = [
  { href: "/", label: "Dashboard" },
  { href: "/reports/2026-03", label: "Reports" },
  { href: "/compare/2026-03", label: "Compare" },
  { href: "/uploads", label: "Uploads" }
];

export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body className={`${dmSans.variable} ${jetBrainsMono.variable}`}>
        <div className="app-shell">
          <header className="topbar">
            <div className="brand">
              <div className="brand-mark">FR</div>
              <div className="brand-copy">
                <span className="brand-title">Finance Report Console</span>
                <span className="brand-subtitle">
                  Monthly executive summary workspace
                </span>
              </div>
            </div>
            <nav className="nav">
              {navItems.map((item) => (
                <Link key={item.href} href={item.href}>
                  {item.label}
                </Link>
              ))}
            </nav>
          </header>
          {children}
        </div>
      </body>
    </html>
  );
}
