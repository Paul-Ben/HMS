import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthIntro } from "@/components/auth/auth-intro";
import { updatePasswordAction } from "@/app/auth-actions";

export default function ResetPasswordPage() {
  return (
    <>
      <AuthIntro
        eyebrow="Account recovery"
        title="Choose a new password"
        description="Use at least eight characters, including a letter and a number."
      />
      <AuthForm
        action={updatePasswordAction}
        submitLabel="Update password"
        fields={[
          {
            name: "password",
            label: "New password",
            type: "password",
            autoComplete: "new-password",
            placeholder: "At least 8 characters",
          },
          {
            name: "confirmPassword",
            label: "Confirm password",
            type: "password",
            autoComplete: "new-password",
            placeholder: "Repeat your new password",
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
