import Link from "next/link";

import { EmptyStateRow } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getServerCaller } from "@/lib/trpc-caller";

export const dynamic = "force-dynamic";

export default async function ContactsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}): Promise<React.ReactElement> {
  // searchParams unwrap and tRPC caller setup are independent — parallelize so
  // the route's only sequential await is the actual list query.
  const [{ q }, trpc] = await Promise.all([searchParams, getServerCaller()]);
  const contacts = await trpc.contacts.list({ search: q });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Contacts</h1>
          <p className="text-sm text-muted-foreground">People and organizations you work with.</p>
        </div>
        <Button asChild>
          <Link href="/contacts/new">New contact</Link>
        </Button>
      </div>

      <form className="flex max-w-md items-center gap-2">
        <Input name="q" placeholder="Search by name, email, or organization" defaultValue={q ?? ""} />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Organization</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Leads</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {contacts.length === 0 ? (
                <EmptyStateRow
                  colSpan={5}
                  title="No contacts yet"
                  body="Contacts are people and organisations you work with. Once added, you can attach leads, quotes, and projects to them."
                  cta={{ label: "Add a contact", href: "/contacts/new" }}
                />
              ) : null}
              {contacts.map((c) => (
                <tr key={c.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium">
                    <Link href={`/contacts/${c.id}`} className="hover:underline">
                      {c.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {c.organization ?? "—"}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{c.email ?? "—"}</td>
                  <td className="px-4 py-3 font-mono text-xs">{c.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-xs">{c._count.leads}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
