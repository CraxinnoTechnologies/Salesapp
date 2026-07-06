// Platform configuration overview. Read-only: shows which integrations are
// wired via env without exposing any secret values.

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

type ConfigItem = { label: string; detail: string; configured: boolean };

export default function AdminSettingsPage(): React.ReactElement {
  const integrations: ConfigItem[] = [
    {
      label: "Database",
      detail: process.env.DATABASE_URL?.includes("localhost")
        ? "Local Postgres (dev)"
        : "Remote Postgres",
      configured: Boolean(process.env.DATABASE_URL),
    },
    {
      label: "Auth secret",
      detail: "NextAuth session signing",
      configured: Boolean(process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET),
    },
    {
      label: "Email (Resend)",
      detail: "Transactional email delivery",
      configured: Boolean(process.env.RESEND_API_KEY),
    },
    {
      label: "Payments (Stripe)",
      detail: "Subscriptions and invoicing",
      configured: Boolean(process.env.STRIPE_SECRET_KEY),
    },
    {
      label: "Payments (Razorpay)",
      detail: "India payment rail",
      configured: Boolean(process.env.RAZORPAY_KEY_SECRET),
    },
    {
      label: "File storage (Cloudflare R2)",
      detail: "Falls back to local disk in dev when unset",
      configured: Boolean(process.env.R2_ACCESS_KEY_ID),
    },
    {
      label: "Claude API",
      detail: "Project assistant (Ask Claude)",
      configured: Boolean(process.env.ANTHROPIC_API_KEY),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Platform settings</h1>
        <p className="text-sm text-muted-foreground">
          Integration status, read from the server environment. Values are managed via env vars —
          never through this UI.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Integrations</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ul className="divide-y">
            {integrations.map((item) => (
              <li key={item.label} className="flex items-center justify-between gap-4 px-6 py-3">
                <div>
                  <p className="text-sm font-medium">{item.label}</p>
                  <p className="text-xs text-muted-foreground">{item.detail}</p>
                </div>
                {item.configured ? (
                  <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    Configured
                  </span>
                ) : (
                  <span className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                    Not configured
                  </span>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Environment</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <div className="flex items-center justify-between border-b pb-3">
            <span className="text-muted-foreground">Node environment</span>
            <span className="font-mono text-xs">{process.env.NODE_ENV}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">App base domain</span>
            <span className="font-mono text-xs">
              {process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "not set"}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
