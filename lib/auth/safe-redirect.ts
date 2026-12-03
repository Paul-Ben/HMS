export function safeNextPath(value: string | null | undefined, fallback = "/dashboard"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  return value;
}

export function formString(value: FormDataEntryValue | null | undefined): string {
  return typeof value === "string" ? value : "";
}
