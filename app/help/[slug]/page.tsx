import Link from "next/link";
import { notFound } from "next/navigation";

import { Card, CardContent } from "@/components/ui/card";
import { findArticle, HELP_ARTICLES } from "@/lib/help-articles";

export const dynamic = "force-static";

export function generateStaticParams() {
  return HELP_ARTICLES.map((a) => ({ slug: a.slug }));
}

export default async function HelpArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<React.ReactElement> {
  const { slug } = await params;
  const article = findArticle(slug);
  if (!article) notFound();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-6 py-16">
      <nav className="text-xs text-muted-foreground">
        <Link href="/help" className="hover:underline">
          ← All articles
        </Link>
      </nav>
      <header className="flex flex-col gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {article.section}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">{article.title}</h1>
        <p className="text-muted-foreground">{article.description}</p>
      </header>

      <Card>
        <CardContent className="prose prose-sm dark:prose-invert max-w-none p-8 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-xs [&_code]:font-mono [&_li]:my-1 [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-5">
          {article.body()}
        </CardContent>
      </Card>
    </main>
  );
}
