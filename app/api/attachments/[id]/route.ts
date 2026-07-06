// Authenticated attachment download. R2-backed objects redirect to a
// short-lived signed URL; local-dev objects stream from disk.

import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/lib/auth";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getAttachmentDownload } from "@/server/services/attachments";
import { Role } from "@prisma/client";

const STAFF_ROLES: Role[] = [
  Role.COMPANY_ADMIN,
  Role.MANAGER,
  Role.SALES_REP,
  Role.TEAM_MEMBER,
];

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  const [session, tenant] = await Promise.all([auth(), resolveTenantFromRequest()]);
  if (!session?.user || !tenant) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const isSuper = session.user.roles.includes(Role.SUPER_ADMIN);
  if (!isSuper && session.user.companyId !== tenant.companyId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  // Attachments are internal quote/invoice reference files — staff only. A
  // CLIENT-role user must not download them by id.
  const isStaff = session.user.roles.some((r) => STAFF_ROLES.includes(r));
  if (!isSuper && !isStaff) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const download = await getAttachmentDownload(id, tenant.companyId);
  if (!download) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (download.handle.kind === "redirect") {
    return NextResponse.redirect(download.handle.url, 302);
  }

  // RFC 5987 encoding so filenames with spaces/unicode survive the header.
  const encodedName = encodeURIComponent(download.name);
  return new Response(new Uint8Array(download.handle.data), {
    headers: {
      "Content-Type": download.mimeType,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodedName}`,
      "Cache-Control": "private, no-store",
    },
  });
}
