"use client";

import { useActionState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AuthFormState } from "@/lib/auth/form-state";

export type AuthField = {
  name: string;
  label: string;
  type?: "text" | "email" | "password";
  autoComplete?: string;
  placeholder?: string;
  options?: { value: string; label: string }[];
};

type AuthFormProps = {
  action: (state: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  fields: AuthField[];
  submitLabel: string;
  hiddenFields?: Record<string, string>;
  footer?: ReactNode;
};

export function AuthForm({
  action,
  fields,
  submitLabel,
  hiddenFields,
  footer,
}: AuthFormProps) {
  const [state, formAction, pending] = useActionState(action, {});

  return (
    <form action={formAction} className="space-y-5">
      {Object.entries(hiddenFields ?? {}).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}

      {state.message && (
        <div
          className={`flex items-start gap-2.5 rounded-lg border px-3 py-2.5 text-sm ${
            state.status === "error"
              ? "border-destructive/30 bg-destructive/5 text-destructive"
              : "border-sage/40 bg-sage/10 text-[#4f6b4a]"
          }`}
          role="status"
        >
          {state.status === "error" ? (
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
          ) : (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          )}
          <span>{state.message}</span>
        </div>
      )}

      {fields.map((field) => {
        const error = state.errors?.[field.name]?.[0];
        const value = state.values?.[field.name] ?? "";

        return (
          <div key={field.name} className="space-y-2">
            <Label
              htmlFor={field.name}
              className="text-[10px] font-bold tracking-[0.18em] text-navy/70 uppercase"
            >
              {field.label}
            </Label>
            {field.options ? (
              <select
                id={field.name}
                name={field.name}
                defaultValue={value}
                className="h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id={field.name}
                name={field.name}
                type={field.type ?? "text"}
                autoComplete={field.autoComplete}
                placeholder={field.placeholder}
                defaultValue={value}
                aria-invalid={Boolean(error)}
                className="h-10 px-3"
              />
            )}
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>
        );
      })}

      <Button type="submit" disabled={pending} className="h-11 w-full text-sm font-semibold">
        {pending ? "Please wait…" : submitLabel}
      </Button>

      {footer && <div className="pt-1 text-center text-xs text-muted-foreground">{footer}</div>}
    </form>
  );
}
