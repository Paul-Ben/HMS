import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthIntro } from "@/components/auth/auth-intro";
import { forgotPasswordAction } from "@/app/auth-actions";

export default function ForgotPasswordPage() {
  return (
    <>
      <AuthIntro
        eyebrow="Account recovery"
        title="Reset your password"
        description="We will send a secure reset link to your registered email address."
      />
      <AuthForm
        action={forgotPasswordAction}
        submitLabel="Send reset link"
        fields={[
          {
            name: "email",
            label: "Email address",
            type: "email",
            autoComplete: "email",
            placeholder: "you@example.com",
          },
        ]}
        footer={
          <Link href="/login" className="hover:text-navy hover:underline">
            Back to sign in
          </Link>
        }
      />
    </>
  );
}
