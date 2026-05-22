"use client";

import { useActionState, useState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signupAction, type SignupState } from "./actions";

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 63);
}

export function SignupForm({ rootDomain }: { rootDomain: string }): React.ReactElement {
  const [state, formAction, pending] = useActionState<SignupState, FormData>(signupAction, null);
  const [companyName, setCompanyName] = useState("");
  const [subdomain, setSubdomain] = useState("");
  const [subdomainTouched, setSubdomainTouched] = useState(false);

  const effectiveSubdomain = subdomainTouched ? subdomain : slugify(companyName);

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <FieldGroup label="Company name" name="companyName" error={state?.fieldErrors?.companyName}>
        <Input
          id="companyName"
          name="companyName"
          required
          value={companyName}
          onChange={(e) => setCompanyName(e.target.value)}
        />
      </FieldGroup>

      <FieldGroup label="Workspace URL" name="subdomain" error={state?.fieldErrors?.subdomain}>
        <div className="flex items-center gap-2">
          <Input
            id="subdomain"
            name="subdomain"
            required
            value={effectiveSubdomain}
            onChange={(e) => {
              setSubdomainTouched(true);
              setSubdomain(slugify(e.target.value));
            }}
            className="font-mono"
          />
          <span className="text-sm text-muted-foreground">.{rootDomain}</span>
        </div>
      </FieldGroup>

      <FieldGroup label="Your name" name="adminName" error={state?.fieldErrors?.adminName}>
        <Input id="adminName" name="adminName" autoComplete="name" required />
      </FieldGroup>

      <FieldGroup label="Email" name="adminEmail" error={state?.fieldErrors?.adminEmail}>
        <Input id="adminEmail" name="adminEmail" type="email" autoComplete="email" required />
      </FieldGroup>

      <FieldGroup
        label="Password"
        name="adminPassword"
        error={state?.fieldErrors?.adminPassword}
        hint="At least 10 characters"
      >
        <Input
          id="adminPassword"
          name="adminPassword"
          type="password"
          autoComplete="new-password"
          required
          minLength={10}
        />
      </FieldGroup>

      {state?.formError ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {state.formError}
        </p>
      ) : null}

      <Button type="submit" disabled={pending}>
        {pending ? "Creating your workspace…" : "Start free trial"}
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        14-day free trial. No card required.
      </p>

      <p className="text-center text-sm text-muted-foreground">
        Already on board?{" "}
        <Link href="/login" className="font-medium text-foreground underline-offset-4 hover:underline">
          Sign in
        </Link>
      </p>
    </form>
  );
}

function FieldGroup({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={name}>{label}</Label>
      {children}
      {hint && !error ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  );
}
