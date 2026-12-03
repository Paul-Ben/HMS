import type { Metadata } from "next";
import { Suspense } from "react";
import { SessionGuard } from "@/components/auth/session-guard";
import { PageLoading } from "@/components/shared/page-loading";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { PrototypeProvider } from "@/components/dashboard/prototype-provider";

export const metadata: Metadata = {
  title: "Staff dashboard",
  description: "Aurelia Hotel & Suites operations dashboard prototype.",
  robots: { index: false, follow: false },
};

// The dashboard is session-gated: every visit reads the current user's role
// and permissions, so the route is rendered at request time. Instant
// navigation validation does not apply to it.
export const instant = false;

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <Suspense fallback={<PageLoading />}>
      <SessionGuard>
        <PrototypeProvider>
          <DashboardShell>{children}</DashboardShell>
        </PrototypeProvider>
      </SessionGuard>
    </Suspense>
  );
}
