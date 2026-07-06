import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { InvoicePdf, type InvoicePdfData } from "@/lib/pdf/invoice";
import { Role } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Args = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Args): Promise<Response> {
  const { id } = await params;
  const token = req.nextUrl.searchParams.get("token");

  const invoice = await db.$raw.invoice.findUnique({
    where: { id },
    include: {
      company: { select: { name: true, gstin: true } },
      contact: {
        select: { name: true, organization: true, email: true, phone: true, clientUserId: true },
      },
      items: { orderBy: { order: "asc" } },
    },
  });
  if (!invoice) return new Response("Not found", { status: 404 });

  // Authz: a valid share-token, or an authenticated user of the owning
  // company. The tenant-subdomain header alone is NOT auth — middleware sets
  // it for anonymous requests too.
  if (token) {
    if (invoice.shareToken !== token) return new Response("Forbidden", { status: 403 });
  } else {
    const session = await auth();
    if (!session?.user) return new Response("Unauthorized", { status: 401 });
    const isSuper = session.user.roles.includes(Role.SUPER_ADMIN);
    if (!isSuper) {
      if (session.user.companyId !== invoice.companyId) {
        return new Response("Forbidden", { status: 403 });
      }
      // CLIENT users only see invoices billed to their own linked contact.
      if (
        session.user.roles.includes(Role.CLIENT) &&
        invoice.contact.clientUserId !== session.user.id
      ) {
        return new Response("Forbidden", { status: 403 });
      }
    }
  }

  const data: InvoicePdfData = {
    company: { name: invoice.company.name, gstin: invoice.company.gstin },
    contact: {
      name: invoice.contact.name,
      organization: invoice.contact.organization,
      email: invoice.contact.email,
      phone: invoice.contact.phone,
    },
    invoice: {
      invoiceNumber: invoice.invoiceNumber,
      status: invoice.status,
      currency: invoice.currency,
      subtotal: invoice.subtotal.toFixed(2),
      taxAmount: invoice.taxAmount.toFixed(2),
      total: invoice.total.toFixed(2),
      issuedAt: invoice.issuedAt,
      dueDate: invoice.dueDate,
      paidAt: invoice.paidAt,
      paymentRef: invoice.paymentRef,
      notes: invoice.notes,
    },
    items: invoice.items.map((i) => ({
      description: i.description,
      qty: i.qty.toString(),
      unitPrice: i.unitPrice.toFixed(2),
      taxRate: i.taxRate.toFixed(2),
      taxAmount: i.taxAmount.toFixed(2),
      total: i.total.toFixed(2),
    })),
  };

  const buffer = await renderToBuffer(<InvoicePdf {...data} />);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="invoice-${invoice.invoiceNumber}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}
