import "server-only";

import { Prisma, db, tenantData } from "@/lib/db";
import { logActivity } from "@/server/services/activity";

export type ContactInput = {
  name: string;
  email?: string;
  phone?: string;
  organization?: string;
  notes?: string;
};

export async function listContacts(opts?: { search?: string }) {
  return db.contact.findMany({
    where: opts?.search
      ? {
          OR: [
            { name: { contains: opts.search, mode: "insensitive" } },
            { email: { contains: opts.search, mode: "insensitive" } },
            { organization: { contains: opts.search, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      organization: true,
      createdAt: true,
      _count: { select: { leads: true, quotes: true, projects: true } },
    },
  });
}

export async function getContact(id: string) {
  return db.contact.findUnique({
    where: { id },
    include: {
      leads: { select: { id: true, status: true, value: true, createdAt: true } },
      // Everything this contact is tied to across the workspace — rendered as
      // navigable lists on the contact page.
      projects: {
        orderBy: { updatedAt: "desc" },
        select: { id: true, name: true, status: true, deliveryDate: true },
      },
      quotes: {
        orderBy: { createdAt: "desc" },
        select: { id: true, quoteNumber: true, status: true, total: true, currency: true, createdAt: true },
      },
      invoices: {
        orderBy: { issuedAt: "desc" },
        select: { id: true, invoiceNumber: true, status: true, total: true, currency: true, dueDate: true },
      },
    },
  });
}

export async function createContact(input: ContactInput, actorUserId: string) {
  const contact = await db.contact.create({
    data: tenantData<Prisma.ContactUncheckedCreateInput>({
      name: input.name.trim(),
      email: input.email?.trim().toLowerCase() || null,
      phone: input.phone?.trim() || null,
      organization: input.organization?.trim() || null,
      notes: input.notes?.trim() || null,
    }),
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Contact",
    entityId: contact.id,
    action: "created",
    metadata: { name: contact.name },
  });
  return contact;
}

export async function updateContact(id: string, input: Partial<ContactInput>, actorUserId: string) {
  const contact = await db.contact.update({
    where: { id },
    data: {
      name: input.name?.trim(),
      email: input.email !== undefined ? input.email?.trim().toLowerCase() || null : undefined,
      phone: input.phone !== undefined ? input.phone?.trim() || null : undefined,
      organization:
        input.organization !== undefined ? input.organization?.trim() || null : undefined,
      notes: input.notes !== undefined ? input.notes?.trim() || null : undefined,
    },
  });
  await logActivity({
    userId: actorUserId,
    entityType: "Contact",
    entityId: contact.id,
    action: "updated",
  });
  return contact;
}

export async function deleteContact(id: string, actorUserId: string) {
  await db.contact.delete({ where: { id } });
  await logActivity({
    userId: actorUserId,
    entityType: "Contact",
    entityId: id,
    action: "deleted",
  });
}
