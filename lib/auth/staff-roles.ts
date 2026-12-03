export const STAFF_ROLES = [
  { key: "manager", label: "Manager", department: "front_desk" },
  { key: "receptionist", label: "Receptionist", department: "front_desk" },
  { key: "housekeeping", label: "Housekeeping", department: "housekeeping" },
  { key: "laundry", label: "Laundry", department: "laundry" },
  { key: "cook", label: "Kitchen", department: "kitchen" },
  { key: "bartender", label: "Bar", department: "bar" },
  { key: "waiter", label: "Waiter", department: "restaurant" },
  { key: "accountant", label: "Accountant", department: "accounting" },
] as const;

export type StaffRoleKey = (typeof STAFF_ROLES)[number]["key"];

export const STAFF_ROLE_KEYS = STAFF_ROLES.map((role) => role.key) as [
  StaffRoleKey,
  ...StaffRoleKey[],
];

export function staffRoleDetails(key: string) {
  return STAFF_ROLES.find((role) => role.key === key);
}
