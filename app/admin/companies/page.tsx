import Link from "next/link";

import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { getServerCaller } from "@/lib/trpc-caller";
import { CompanyStatus } from "@prisma/client";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ status?: string; q?: string }>;

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.ReactElement> {
  const params = await searchParams;
  const status =
    params.status === "ACTIVE" || params.status === "SUSPENDED" || params.status === "CANCELLED"
      ? (params.status as CompanyStatus)
      : undefined;

  const trpc = await getServerCaller();
  const companies = await trpc.admin.companies.list({ status, search: params.q });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Companies</h1>
        <p className="text-sm text-muted-foreground">
          All tenants on the platform. Suspend cuts off app access immediately.
        </p>
      </div>

      <form className="flex items-center gap-2">
        <Input name="q" placeholder="Search by name or subdomain" defaultValue={params.q ?? ""} />
        <select
          name="status"
          defaultValue={params.status ?? ""}
          className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm"
        >
          <option value="">Any status</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
        <Button type="submit" variant="outline">
          Filter
        </Button>
      </form>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Company</th>
                <th className="px-4 py-3 font-medium">Subdomain</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Subscription</th>
                <th className="px-4 py-3 font-medium">Users</th>
                <th className="px-4 py-3 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {companies.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                    No companies match those filters.
                  </td>
                </tr>
              ) : null}
              {companies.map((c) => (
                <tr key={c.id} className="relative hover:bg-muted/30">
                  <td className="px-4 py-3 font-medium">
                    <Link href={`/companies/${c.id}`} className="hover:underline">
                      {/* Stretched link — makes the entire row clickable. */}
                      <span className="absolute inset-0" aria-hidden />
                      {c.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{c.subdomain}</td>
                  <td className="px-4 py-3">
                    <span
                      className={
                        c.status === CompanyStatus.ACTIVE
                          ? "rounded-full bg-secondary px-2 py-0.5 text-xs font-medium"
                          : "rounded-full border px-2 py-0.5 text-xs text-muted-foreground"
                      }
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {c.subscription ? `${c.subscription.plan.name} · ${c.subscription.status}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs">{c._count.users}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {c.createdAt.toLocaleDateString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
