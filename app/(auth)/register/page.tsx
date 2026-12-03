import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthIntro } from "@/components/auth/auth-intro";
import { registerAction } from "@/app/auth-actions";

export default function RegisterPage() {
  return (
    <>
      <AuthIntro
        eyebrow="Guest account"
        title="Create your account"
        description="Keep your reservation, folio and payment details in one secure place."
      />
      <AuthForm
        action={registerAction}
        submitLabel="Create account"
        fields={[
          {
            name: "fullName",
            label: "Full name",
            autoComplete: "name",
            placeholder: "Adaeze Okafor",
          },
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
            autoComplete: "new-password",
            placeholder: "At least 8 characters",
          },
        ]}
        footer={
          <span>
            Already registered?{" "}
            <Link href="/login" className="font-semibold text-navy hover:underline">
              Sign in
            </Link>
          </span>
        }
      />
    </>
  );
}
