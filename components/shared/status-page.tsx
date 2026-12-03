import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/shared/logo";

export function StatusPage({
  code,
  title,
  description,
  actionLabel,
  actionHref,
  children,
}: {
  code: string;
  title: string;
  description: string;
  actionLabel: string;
  actionHref: string;
  children?: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f2ea] px-4 py-12">
      <div className="w-full max-w-lg rounded-2xl border border-border/70 bg-white/95 p-8 text-center shadow-[0_24px_80px_-40px_rgba(10,30,45,0.45)] sm:p-12">
        <div className="mb-7 flex justify-center">
          <Logo />
        </div>
        <p className="font-heading text-6xl text-gold">{code}</p>
        <h1 className="mt-3 font-heading text-3xl text-navy">{title}</h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
          {description}
        </p>
        {children}
        <Link
          href={actionHref}
          className="mt-7 inline-flex h-11 items-center justify-center rounded-full bg-navy px-6 text-sm font-semibold text-white transition-colors hover:bg-navy/90"
        >
          {actionLabel}
        </Link>
      </div>
    </main>
  );
}
