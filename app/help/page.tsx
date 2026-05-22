import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { articlesBySection } from "@/lib/help-articles";

export const dynamic = "force-static";

export default function HelpIndex(): React.ReactElement {
  const sections = articlesBySection();
  const order = ["Getting started", "Sales", "Delivery", "Security"];

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-16">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Help center</h1>
        <p className="text-muted-foreground">
          Short answers to common questions. Can&rsquo;t find what you need? Email{" "}
          <a href="mailto:sales@craxinno.com" className="underline">
            sales@craxinno.com
          </a>
          .
        </p>
      </header>

      {order
        .filter((s) => (sections[s]?.length ?? 0) > 0)
        .map((s) => (
          <section key={s} className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              {s}
            </h2>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {sections[s]!.map((a) => (
                <Link key={a.slug} href={`/help/${a.slug}`} className="block">
                  <Card className="transition-colors hover:bg-muted/30">
                    <CardHeader>
                      <CardTitle className="text-base">{a.title}</CardTitle>
                      <CardDescription>{a.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="pb-6 text-xs text-muted-foreground">
                      Read →
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ))}
    </main>
  );
}
