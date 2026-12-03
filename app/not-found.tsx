import { StatusPage } from "@/components/shared/status-page";

export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="We couldn't find that page"
      description="The page may have moved, or the link may be incomplete."
      actionLabel="Return home"
      actionHref="/"
    />
  );
}
