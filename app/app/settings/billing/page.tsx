import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function BillingSettingsPage(): React.ReactElement {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Billing</h1>
        <p className="text-sm text-muted-foreground">
          Manage your subscription, payment method, and invoices.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Add a payment method</CardTitle>
          <CardDescription>
            Stripe Elements lands in Phase 1.5 — for now this is a placeholder
            so the gating flow works end-to-end.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Once Stripe test keys are wired in <code>.env.local</code>, this page
          will mount Stripe Elements, attach the payment method to the local
          Stripe customer, and call{" "}
          <code>createStripeSubscription</code> from{" "}
          <code>lib/payments/stripe.ts</code>.
        </CardContent>
      </Card>
    </div>
  );
}
