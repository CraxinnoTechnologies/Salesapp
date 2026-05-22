import Link from "next/link";

import { Button } from "@/components/ui/button";

export default function HomePage(): React.ReactElement {
  return (
    <section className="mx-auto flex w-full max-w-6xl flex-col items-start gap-6 px-6 py-24">
      <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">
        Sales, quotes, invoices and projects — one workspace per company.
      </h1>
      <p className="max-w-2xl text-lg text-muted-foreground">
        Capture leads, send quotes, invoice, deliver work, and let your clients
        track everything in one branded portal.
      </p>
      <div className="flex items-center gap-3">
        <Button asChild size="lg">
          <Link href="/signup">Start free trial</Link>
        </Button>
        <Button asChild size="lg" variant="ghost">
          <Link href="/pricing">See pricing</Link>
        </Button>
      </div>
    </section>
  );
}
