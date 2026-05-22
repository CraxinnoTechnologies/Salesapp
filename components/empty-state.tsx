import Link from "next/link";

import { Button } from "@/components/ui/button";

/**
 * Friendly first-run cell for empty list tables. Drops in as a table row, a
 * card content, or standalone — accepts whatever `as` produces.
 */
export function EmptyState({
  title,
  body,
  cta,
}: {
  title: string;
  body: string;
  cta?: { label: string; href: string };
}): React.ReactElement {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <p className="text-sm font-semibold">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{body}</p>
      {cta ? (
        <Button asChild size="sm" className="mt-2">
          <Link href={cta.href}>{cta.label}</Link>
        </Button>
      ) : null}
    </div>
  );
}

/** Variant that sits inside a single full-width <td>. */
export function EmptyStateRow(props: {
  colSpan: number;
  title: string;
  body: string;
  cta?: { label: string; href: string };
}): React.ReactElement {
  return (
    <tr>
      <td colSpan={props.colSpan} className="p-0">
        <EmptyState title={props.title} body={props.body} cta={props.cta} />
      </td>
    </tr>
  );
}
