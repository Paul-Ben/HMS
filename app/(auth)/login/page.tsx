import Link from "next/link";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthIntro } from "@/components/auth/auth-intro";
import { Skeleton } from "@/components/ui/skeleton";
import { signInAction } from "@/app/auth-actions";
import { safeNextPath } from "@/lib/auth/safe-redirect";

type LoginPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const ERROR_MESSAGES: Record<string, string> = {
  "invalid-link": "That sign-in link is invalid. Request a fresh one.",
  "expired-link": "That link has expired. Request a fresh one.",
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <>
      <AuthIntro
        eyebrow="Secure access"
        title="Welcome back"
        description="Sign in to manage reservations, operations and your stay."
      />
      <Suspense fallback={<LoginFormFallback />}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LoginForm({ searchParams }: LoginPageProps) {
  const query = await searchParams;
  const rawNext = Array.isArray(query.next) ? query.next[0] : query.next;
  const rawError = Array.isArray(query.error) ? query.error[0] : query.error;
  const error = rawError ? ERROR_MESSAGES[rawError] : undefined;

  return (
    <>
      {error && (
        <p className="mb-5 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm text-destructive">
          {error}
        </p>
      )}
      <AuthForm
        action={signInAction}
        submitLabel="Sign in"
        hiddenFields={{ next: safeNextPath(rawNext) }}
        fields={[
          {
            name: "email",
            label: "Email address",
            type: "email",
            autoComplete: "email",
            placeholder: "you@example.com",
          },
          {
            name: "password",
            label: "Password",
            type: "password",
            autoComplete: "current-password",
            placeholder: "••••••••",
          },
        ]}
        footer={
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
            <Link href="/forgot-password" className="hover:text-navy hover:underline">
              Forgot password?
            </Link>
            <span aria-hidden="true">·</span>
            <Link href="/register" className="hover:text-navy hover:underline">
              Create a guest account
            </Link>
          </div>
        }
      />
    </>
  );
}

function LoginFormFallback() {
  return (
    <div className="space-y-5">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-10 w-full" />
    </div>
  );
}
