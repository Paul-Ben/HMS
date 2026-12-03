import type { ReactNode } from "react";
import { requireAuth } from "@/lib/auth/guards";

export async function SessionGuard({ children }: { children: ReactNode }) {
  await requireAuth();
  return <>{children}</>;
}
