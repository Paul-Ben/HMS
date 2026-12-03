import { StatusPage } from "@/components/shared/status-page";

export default function ForbiddenPage() {
  return (
    <StatusPage
      code="403"
      title="Access restricted"
      description="Your account does not have permission to view this area. Contact a manager if you need access."
      actionLabel="Go to dashboard"
      actionHref="/dashboard"
    />
  );
}
