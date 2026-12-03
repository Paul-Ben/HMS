import { redirect } from "next/navigation";
import { getDefaultDashboard } from "@/lib/auth/guards";

export default async function DashboardIndexPage() {
  redirect(`/dashboard/${await getDefaultDashboard()}`);
}
