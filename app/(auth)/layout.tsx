import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Logo } from "@/components/shared/logo";

export const metadata: Metadata = {
  title: "Account access",
  description: "Sign in to Aurelia Hotel & Suites.",
  robots: { index: false, follow: false },
};

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#f6f2ea] px-4 py-12">
      <div className="pointer-events-none absolute -top-48 -right-40 size-[32rem] rounded-full bg-gold/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-56 -left-40 size-[34rem] rounded-full bg-navy/10 blur-3xl" />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="rounded-2xl border border-border/70 bg-white/95 p-7 shadow-[0_24px_80px_-40px_rgba(10,30,45,0.45)] sm:p-9">
          {children}
        </div>
      </div>
    </main>
  );
}
