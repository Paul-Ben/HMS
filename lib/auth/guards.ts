import { forbidden, unauthorized } from "next/navigation";
import { connection } from "next/server";
import type { RoleSlug } from "@/lib/roles";
import { getAuthContext, type AuthContext } from "@/lib/auth/dal";

type AccessRule = {
  roles: string[];
  permissions: string[];
};

const DASHBOARD_ACCESS: Record<RoleSlug, AccessRule> = {
  owner: { roles: ["owner"], permissions: ["reports.financial"] },
  manager: { roles: ["manager"], permissions: ["staff.manage"] },
  receptionist: { roles: [], permissions: ["reservation.create"] },
  housekeeping: { roles: [], permissions: ["housekeeping.execute"] },
  laundry: { roles: [], permissions: ["laundry.read"] },
  kitchen: { roles: [], permissions: ["order.kitchen.update"] },
  bar: { roles: [], permissions: ["order.bar.update"] },
  waiter: { roles: [], permissions: ["order.deliver"] },
  accountant: { roles: [], permissions: ["reports.financial"] },
  inventory: { roles: [], permissions: ["inventory.read"] },
};

function matchesAny(values: string[], allowed: string[]): boolean {
  return allowed.some((value) => values.includes(value));
}

function hasAccess(context: AuthContext, rule: AccessRule): boolean {
  return (
    matchesAny(context.roles, rule.roles) ||
    matchesAny(context.permissions, rule.permissions)
  );
}

export async function requireAuth(): Promise<AuthContext> {
  // Reading the session reads the clock: the Supabase auth client checks token
  // expiry while it loads a session. Cache Components treats that as an
  // unstable value during a prerender, so protected routes are rendered at
  // request time instead of being prerendered.
  await connection();

  const context = await getAuthContext();
  if (!context) unauthorized();
  return context;
}

export async function requireRole(...allowedRoles: string[]): Promise<AuthContext> {
  const context = await requireAuth();
  if (!matchesAny(context.roles, allowedRoles)) forbidden();
  return context;
}

export async function requirePermission(...allowedPermissions: string[]): Promise<AuthContext> {
  const context = await requireAuth();
  if (!matchesAny(context.permissions, allowedPermissions)) forbidden();
  return context;
}

export async function requireDashboardAccess(role: string): Promise<AuthContext> {
  const context = await requireAuth();
  const rule = DASHBOARD_ACCESS[role as RoleSlug];
  if (!rule || !hasAccess(context, rule)) forbidden();
  return context;
}

export async function getDefaultDashboard(): Promise<RoleSlug> {
  const context = await requireAuth();
  const order: RoleSlug[] = [
    "manager",
    "receptionist",
    "kitchen",
    "bar",
    "waiter",
    "housekeeping",
    "laundry",
    "accountant",
    "inventory",
    "owner",
  ];
  return order.find((role) => hasAccess(context, DASHBOARD_ACCESS[role])) ?? "manager";
}
