import { Suspense } from "react";
import Link from "next/link";
import { AuthForm } from "@/components/auth/auth-form";
import { AuthIntro } from "@/components/auth/auth-intro";
import { inviteStaffAction } from "@/app/auth-actions";
import { requirePermission } from "@/lib/auth/guards";
import { STAFF_ROLES } from "@/lib/auth/staff-roles";

async function InviteForm() {
  await requirePermission("staff.manage");

  return (
    <AuthForm
      action={inviteStaffAction}
      submitLabel="Send invitation"
      fields={[
        {
          name: "fullName",
          label: "Full name",
          autoComplete: "name",
          placeholder: "Amara Osei",
        },
        {
          name: "email",
          label: "Email address",
          type: "email",
          autoComplete: "email",
          placeholder: "staff@example.com",
        },
        {
          name: "role",
          label: "Role",
          options: STAFF_ROLES.map((role) => ({ value: role.key, label: role.label })),
        },
      ]}
      footer={
        <Link href="/dashboard" className="hover:text-navy hover:underline">
          Back to dashboard
        </Link>
      }
    />
  );
}

// The invite page checks the current staff member's permissions, so it is
// rendered at request time. Instant navigation validation does not apply.
export const instant = false;

export default function InvitePage() {
  return (
    <>
      <AuthIntro
        eyebrow="Staff access"
        title="Invite a team member"
        description="Create a staff account with the right role and department access."
      />
      <Suspense fallback={<p className="text-sm text-muted-foreground">Checking access…</p>}>
        <InviteForm />
      </Suspense>
    </>
  );
}
