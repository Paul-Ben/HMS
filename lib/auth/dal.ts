import { cache } from "react";
import { logger } from "@/lib/logging";
import { createClient } from "@/lib/supabase/server";

export type AuthUser = {
  id: string;
  email: string | null;
  fullName: string;
  avatarPath: string | null;
};

export type AuthStaff = {
  id: string;
  jobTitle: string;
  departmentId: string | null;
  employmentStatus: string;
};

export type AuthContext = {
  user: AuthUser;
  roles: string[];
  permissions: string[];
  staff: AuthStaff | null;
};

type RoleRow = { role_id: string; roles: { key: string } | null };
type PermissionRow = { permissions: { key: string } | null };
type ProfileRow = {
  id: string;
  full_name: string;
  avatar_path: string | null;
  is_active: boolean;
};
type StaffRow = {
  id: string;
  job_title: string;
  department_id: string | null;
  employment_status: string;
};

export const getAuthContext = cache(async (): Promise<AuthContext | null> => {
  const supabase = await createClient();

  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return null;

  const { data: profileData, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, avatar_path, is_active")
    .eq("id", authData.user.id)
    .maybeSingle<ProfileRow>();

  if (profileError || !profileData?.is_active) {
    if (profileError) {
      logger.warn("Unable to load profile", { error: profileError.message });
    }
    return null;
  }

  const [staffResult, rolesResult] = await Promise.all([
    supabase
      .from("staff_profiles")
      .select("id, job_title, department_id, employment_status")
      .eq("profile_id", authData.user.id)
      .maybeSingle<StaffRow>(),
    supabase
      .from("user_roles")
      .select("role_id, roles(key)")
      .eq("user_id", authData.user.id),
  ]);

  const roleRows = (rolesResult.data ?? []) as unknown as RoleRow[];
  const roles = roleRows
    .map((row) => row.roles?.key)
    .filter((key): key is string => Boolean(key));

  let permissions: string[] = [];
  const roleIds = roleRows.map((row) => row.role_id);
  if (roleIds.length > 0) {
    const { data: permissionData, error: permissionError } = await supabase
      .from("role_permissions")
      .select("permissions(key)")
      .in("role_id", roleIds);

    if (permissionError) {
      logger.warn("Unable to load permissions", { error: permissionError.message });
    } else {
      permissions = ((permissionData ?? []) as unknown as PermissionRow[])
        .map((row) => row.permissions?.key)
        .filter((key): key is string => Boolean(key));
    }
  }

  const staffData = staffResult.data;

  return {
    user: {
      id: authData.user.id,
      email: authData.user.email ?? null,
      fullName: profileData.full_name,
      avatarPath: profileData.avatar_path,
    },
    roles,
    permissions: Array.from(new Set(permissions)),
    staff: staffData
      ? {
          id: staffData.id,
          jobTitle: staffData.job_title,
          departmentId: staffData.department_id,
          employmentStatus: staffData.employment_status,
        }
      : null,
  };
});
