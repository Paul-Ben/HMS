"use client";

import { ErrorBoundaryUi } from "@/components/shared/error-boundary";

export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorBoundaryUi error={error} retry={retry} compact />;
}
