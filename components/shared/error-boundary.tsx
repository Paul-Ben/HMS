"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Logo } from "@/components/shared/logo";

export function ErrorBoundaryUi({
  error,
  retry,
  compact = false,
}: {
  error: unknown;
  retry: () => void;
  compact?: boolean;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String((error as { digest?: unknown }).digest ?? "")
      : "";

  return (
    <div
      className={`flex items-center justify-center bg-[#f6f2ea] ${compact ? "min-h-[24rem] p-6" : "min-h-screen p-6"}`}
    >
      <div className="w-full max-w-lg rounded-2xl border border-border/70 bg-white/95 p-8 text-center shadow-[0_24px_80px_-40px_rgba(10,30,45,0.45)]">
        {!compact && (
          <div className="mb-7 flex justify-center">
            <Logo />
          </div>
        )}
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
          <AlertTriangle className="size-5" />
        </span>
        <h1 className="mt-5 font-heading text-3xl text-navy">Something went wrong</h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
          We could not complete that request. Try again, or return to the dashboard.
        </p>
        {digest && (
          <p className="mt-3 font-mono text-[10px] tracking-wider text-muted-foreground uppercase">
            Reference {digest}
          </p>
        )}
        <div className="mt-7 flex justify-center gap-3">
          <Button type="button" onClick={retry} className="h-10 px-5">
            Try again
          </Button>
          <Link href="/dashboard" className={buttonVariants({ variant: "outline", className: "h-10 px-5" })}>
            Go to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
