import Link from "next/link";
import { notFound } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

import { ContactForm } from "../contact-form";
import { deleteContactAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function ContactDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();

  let contact: Awaited<ReturnType<typeof trpc.contacts.get>>;
  try {
    contact = await trpc.contacts.get({ id });
  } catch {
    notFound();
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{contact.name}</h1>
          <p className="text-sm text-muted-foreground">
            {contact.organization ?? "—"}
            {contact.email ? ` · ${contact.email}` : ""}
          </p>
        </div>
        <form
          action={async () => {
            "use server";
            await deleteContactAction(contact.id);
          }}
        >
          <Button type="submit" variant="destructive">
            Delete
          </Button>
        </form>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Details
        </h2>
        <ContactForm
          initial={{
            id: contact.id,
            name: contact.name,
            email: contact.email,
            phone: contact.phone,
            organization: contact.organization,
            notes: contact.notes,
          }}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
          Leads ({contact.leads.length})
        </h2>
        {contact.leads.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>No leads linked</CardTitle>
              <CardDescription>Create a lead from the contacts page.</CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <Card>
            <CardContent className="p-0">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium">Value</th>
                    <th className="px-4 py-3 font-medium">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {contact.leads.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-3">
                        <Link href={`/leads/${l.id}`} className="hover:underline">
                          {l.status}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-xs">{l.value ? String(l.value) : "—"}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {l.createdAt.toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}
