import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getServerCaller } from "@/lib/trpc-caller";

import { CredentialForm } from "./credential-form";
import { RevealRow } from "./reveal-row";
import { deleteCredentialAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function CredentialsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const trpc = await getServerCaller();
  const [credentials, twoFa] = await Promise.all([
    trpc.credentials.list({ projectId: id }),
    trpc.twoFactor.status(),
  ]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[2fr_1fr]">
      <div className="flex flex-col gap-4">
        {!twoFa.enabled ? (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
            <p className="font-medium">Two-factor authentication is required to view credentials.</p>
            <p className="text-muted-foreground">
              Enroll in{" "}
              <Link href="/settings/security" className="underline">
                Settings → Security
              </Link>{" "}
              before clicking Reveal.
            </p>
          </div>
        ) : null}

        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-medium">Label</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium">Value</th>
                  <th className="px-4 py-3 font-medium">Reveals</th>
                  <th className="px-4 py-3 font-medium">Added</th>
                  <th className="px-4 py-3 font-medium" />
                </tr>
              </thead>
              <tbody className="divide-y">
                {credentials.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      No credentials yet.
                    </td>
                  </tr>
                ) : null}
                {credentials.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium">
                      {c.label}
                      {c.notes ? (
                        <p className="text-xs text-muted-foreground">{c.notes}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs">{c.type}</td>
                    <td className="px-4 py-3">
                      <RevealRow credentialId={c.id} />
                    </td>
                    <td className="px-4 py-3 text-xs">{c._count.accessLogs}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {c.addedBy.name} · {c.createdAt.toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <form
                        action={async () => {
                          "use server";
                          await deleteCredentialAction(id, c.id);
                        }}
                      >
                        <Button type="submit" size="sm" variant="ghost">
                          Delete
                        </Button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      <CredentialForm projectId={id} />
    </div>
  );
}
