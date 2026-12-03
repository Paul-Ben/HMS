"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAuth, requirePermission } from "@/lib/auth/guards";
import type { AuthFormState } from "@/lib/auth/form-state";
import { formString, safeNextPath } from "@/lib/auth/safe-redirect";
import { STAFF_ROLE_KEYS, staffRoleDetails } from "@/lib/auth/staff-roles";
import { getAppUrl } from "@/lib/env";
import { logger } from "@/lib/logging";
import { createAdminClient, createClient } from "@/lib/supabase/server";

const passwordSchema = z
  .string()
  .min(8, { error: "Use at least 8 characters." })
  .regex(/[a-zA-Z]/, { error: "Include at least one letter." })
  .regex(/[0-9]/, { error: "Include at least one number." });

const loginSchema = z.object({
  email: z.email({ error: "Enter a valid email address." }),
  password: z.string().min(1, { error: "Enter your password." }),
  next: z.string().optional(),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2, { error: "Enter your full name." }),
  email: z.email({ error: "Enter a valid email address." }),
  password: passwordSchema,
});

const emailSchema = z.object({
  email: z.email({ error: "Enter a valid email address." }),
});

const passwordUpdateSchema = z.object({
  password: passwordSchema,
  confirmPassword: z.string().min(1, { error: "Confirm your new password." }),
});

const inviteSchema = z.object({
  fullName: z.string().trim().min(2, { error: "Enter the staff member's full name." }),
  email: z.email({ error: "Enter a valid email address." }),
  role: z.enum(STAFF_ROLE_KEYS, { error: "Select a valid role." }),
});

function fieldErrors(error: z.ZodError): Record<string, string[]> {
  const flattened = error.flatten().fieldErrors as Record<string, string[] | undefined>;
  return Object.fromEntries(
    Object.entries(flattened).map(([key, value]) => [key, value ?? []]),
  );
}

function errorState(message: string, errors?: Record<string, string[]>): AuthFormState {
  return { status: "error", message, errors };
}

function successState(message: string, values?: Record<string, string>): AuthFormState {
  return { status: "success", message, values };
}

function formValues(formData: FormData, keys: string[]): Record<string, string> {
  return Object.fromEntries(keys.map((key) => [key, formString(formData.get(key))]));
}

async function provisionProfile(options: {
  userId: string;
  fullName: string;
  email: string;
  roleKey: string;
  departmentKey?: string;
  jobTitle?: string;
  createdBy?: string;
}) {
  const admin = createAdminClient();
  const { error: profileError } = await admin.from("profiles").upsert(
    {
      id: options.userId,
      full_name: options.fullName,
      email: options.email,
      is_active: true,
      ...(options.createdBy ? { created_by: options.createdBy } : {}),
    },
    { onConflict: "id" },
  );
  if (profileError) throw profileError;

  const { data: roleData, error: roleError } = await admin
    .from("roles")
    .select("id")
    .eq("key", options.roleKey)
    .maybeSingle<{ id: string }>();
  if (roleError) throw roleError;
  if (!roleData) throw new Error(`Unknown role: ${options.roleKey}`);

  const { error: userRoleError } = await admin
    .from("user_roles")
    .upsert(
      {
        user_id: options.userId,
        role_id: roleData.id,
        ...(options.createdBy ? { granted_by: options.createdBy } : {}),
      },
      { onConflict: "user_id,role_id", ignoreDuplicates: true },
    );
  if (userRoleError) throw userRoleError;

  if (!options.departmentKey) return;

  const { data: departmentData, error: departmentError } = await admin
    .from("departments")
    .select("id")
    .eq("key", options.departmentKey)
    .maybeSingle<{ id: string }>();
  if (departmentError) throw departmentError;
  if (!departmentData) throw new Error(`Unknown department: ${options.departmentKey}`);

  const { error: staffError } = await admin.from("staff_profiles").upsert(
    {
      profile_id: options.userId,
      staff_number: `STF-${randomUUID().slice(0, 8).toUpperCase()}`,
      department_id: departmentData.id,
      job_title: options.jobTitle ?? options.roleKey,
      employment_status: "active",
      ...(options.createdBy ? { created_by: options.createdBy } : {}),
    },
    { onConflict: "profile_id" },
  );
  if (staffError) throw staffError;
}

export async function signInAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formString(formData.get("email")),
    password: formString(formData.get("password")),
    next: formString(formData.get("next")) || undefined,
  });
  if (!parsed.success) {
    return errorState("Check the highlighted fields.", fieldErrors(parsed.error));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    logger.warn("Sign-in rejected", { reason: error.message });
    return errorState("Email or password is incorrect.", { email: ["Invalid credentials."] });
  }

  revalidatePath("/", "layout");
  redirect(safeNextPath(parsed.data.next));
}

export async function registerAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const values = formValues(formData, ["fullName", "email"]);
  const parsed = registerSchema.safeParse({
    fullName: formString(formData.get("fullName")),
    email: formString(formData.get("email")),
    password: formString(formData.get("password")),
  });
  if (!parsed.success) {
    return errorState("Check the highlighted fields.", fieldErrors(parsed.error));
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${getAppUrl()}/auth/callback?next=/account`,
    },
  });
  if (error) {
    logger.warn("Registration rejected", { reason: error.message });
    return errorState("We could not create that account.", { email: [error.message] });
  }

  if (data.user) {
    try {
      await provisionProfile({
        userId: data.user.id,
        fullName: parsed.data.fullName,
        email: parsed.data.email,
        roleKey: "guest",
      });
    } catch (provisionError) {
      logger.error("Guest profile provisioning failed", {
        error: provisionError instanceof Error ? provisionError.message : "Unknown error",
      });
      return errorState("Account created, but profile setup failed. Please contact support.");
    }
  }

  if (data.session) {
    revalidatePath("/", "layout");
    redirect("/account");
  }

  return successState("Check your email to confirm your account before signing in.", values);
}

export async function forgotPasswordAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const values = formValues(formData, ["email"]);
  const parsed = emailSchema.safeParse({ email: formString(formData.get("email")) });
  if (!parsed.success) {
    return errorState("Check the highlighted fields.", fieldErrors(parsed.error));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${getAppUrl()}/auth/callback?next=/reset-password`,
  });
  if (error) {
    logger.warn("Password reset request failed", { reason: error.message });
  }

  return successState("If that email is registered, a reset link is on its way.", values);
}

export async function updatePasswordAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = passwordUpdateSchema.safeParse({
    password: formString(formData.get("password")),
    confirmPassword: formString(formData.get("confirmPassword")),
  });
  if (!parsed.success) {
    return errorState("Check the highlighted fields.", fieldErrors(parsed.error));
  }
  if (parsed.data.password !== parsed.data.confirmPassword) {
    return errorState("Passwords do not match.", {
      confirmPassword: ["Passwords do not match."],
    });
  }

  await requireAuth();
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    logger.warn("Password update failed", { reason: error.message });
    return errorState("We could not update your password.", {
      password: [error.message],
    });
  }

  revalidatePath("/", "layout");
  return successState("Password updated. You can now continue.");
}

export async function inviteStaffAction(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const values = formValues(formData, ["fullName", "email", "role"]);
  const parsed = inviteSchema.safeParse({
    fullName: formString(formData.get("fullName")),
    email: formString(formData.get("email")),
    role: formString(formData.get("role")),
  });
  if (!parsed.success) {
    return errorState("Check the highlighted fields.", fieldErrors(parsed.error));
  }

  const context = await requirePermission("staff.manage");
  const details = staffRoleDetails(parsed.data.role);
  if (!details) {
    return errorState("Select a valid role.", { role: ["Select a valid role."] });
  }

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.inviteUserByEmail(parsed.data.email, {
    redirectTo: `${getAppUrl()}/auth/callback?next=/reset-password`,
  });
  if (error || !data.user) {
    logger.warn("Staff invitation failed", { reason: error?.message ?? "No user returned" });
    return errorState("We could not send that invitation.", {
      email: [error?.message ?? "Invitation failed."],
    });
  }

  try {
    await provisionProfile({
      userId: data.user.id,
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      roleKey: parsed.data.role,
      departmentKey: details.department,
      jobTitle: details.label,
      createdBy: context.user.id,
    });
  } catch (provisionError) {
    logger.error("Staff profile provisioning failed", {
      role: parsed.data.role,
      error: provisionError instanceof Error ? provisionError.message : "Unknown error",
    });
    return errorState("Invitation sent, but profile setup failed. Please contact support.");
  }

  logger.info("Staff invitation created", { role: parsed.data.role });
  revalidatePath("/", "layout");
  return successState(`Invitation sent to ${parsed.data.fullName}.`, values);
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}
