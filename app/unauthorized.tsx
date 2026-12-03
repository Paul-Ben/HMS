import { StatusPage } from "@/components/shared/status-page";

export default function UnauthorizedPage() {
  return (
    <StatusPage
      code="401"
      title="Sign in to continue"
      description="This area is restricted to authorised hotel staff and registered guests."
      actionLabel="Sign in"
      actionHref="/login"
    />
  );
}
