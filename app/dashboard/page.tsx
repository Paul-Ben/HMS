import { redirect } from "next/navigation";
import { getDefaultDashboard } from "@/lib/auth/guards";

// The index picks the dashboard for the signed-in user, so it is rendered at
// request time. Instant navigation validation does not apply to it.
export const instant = false;

export default async function DashboardIndexPage() {
  redirect(`/dashboard/${await getDefaultDashboard()}`);
}
