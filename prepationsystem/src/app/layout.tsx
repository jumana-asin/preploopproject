import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "PrepLoop — AI interview practice that actually prepares you",
  description:
    "AI-powered mock interviews, resume-based questions, real-time answer evaluation and interview readiness scoring for students and professionals.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="text-slate-900 antialiased">{children}</body>
    </html>
  );
}
