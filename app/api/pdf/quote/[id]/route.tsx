// Renders a Quote PDF on demand. Two access paths:
//   1. Authenticated tenant member fetching by quote id (companyId guarded
//      via the tenant header from middleware).
//   2. Anonymous request with ?token=<shareToken> — used by the public
//      /q/[token] page and by the email "download PDF" link.

import { NextResponse, type NextRequest } from "next/server";
import { renderToBuffer } from "@react-pdf/renderer";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { QuotePdf, type QuotePdfData } from "@/lib/pdf/quote";
import { Role } from "@prisma/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Args = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, { params }: Args): Promise<Response> {
  const { id } = await params;
  const token = req.nextUrl.searchParams.get("token");

  const quote = await db.$raw.quote.findUnique({
    where: { id },
    include: {
      company: { select: { name: true, gstin: true } },
      contact: {
        select: { name: true, organization: true, email: true, phone: true, clientUserId: true },
      },
      items: { orderBy: { order: "asc" } },
    },
  });
  if (!quote) {
    return new Response("Not found", { status: 404 });
  }

  // Authz: a valid share-token, or an authenticated user of the owning
  // company. The tenant-subdomain header alone is NOT auth — middleware sets
  // it for anonymous requests too.
  if (token) {
    if (quote.shareToken !== token) {
      return new Response("Forbidden", { status: 403 });
    }
  } else {
    const session = await auth();
    if (!session?.user) {
      return new Response("Unauthorized", { status: 401 });
    }
    const isSuper = session.user.roles.includes(Role.SUPER_ADMIN);
    if (!isSuper) {
      if (session.user.companyId !== quote.companyId) {
        return new Response("Forbidden", { status: 403 });
      }
      // CLIENT users only see quotes addressed to their own linked contact.
      if (
        session.user.roles.includes(Role.CLIENT) &&
        quote.contact.clientUserId !== session.user.id
      ) {
        return new Response("Forbidden", { status: 403 });
      }
    }
  }

  const data: QuotePdfData = {
    company: { name: quote.company.name, gstin: quote.company.gstin },
    contact: {
      name: quote.contact.name,
      organization: quote.contact.organization,
      email: quote.contact.email,
      phone: quote.contact.phone,
    },
    quote: {
      quoteNumber: quote.quoteNumber,
      status: quote.status,
      currency: quote.currency,
      subtotal: quote.subtotal.toFixed(2),
      taxAmount: quote.taxAmount.toFixed(2),
      total: quote.total.toFixed(2),
      validUntil: quote.validUntil,
      notes: quote.notes,
      termsText: quote.termsText,
      createdAt: quote.createdAt,
    },
    items: quote.items.map((i) => ({
      description: i.description,
      qty: i.qty.toString(),
      unitPrice: i.unitPrice.toFixed(2),
      taxRate: i.taxRate.toFixed(2),
      taxAmount: i.taxAmount.toFixed(2),
      total: i.total.toFixed(2),
    })),
  };

  const buffer = await renderToBuffer(<QuotePdf {...data} />);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `inline; filename="quote-${quote.quoteNumber}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}
