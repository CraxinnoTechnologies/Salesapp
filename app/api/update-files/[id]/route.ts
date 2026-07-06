// Authenticated download for project-update attachments. Team members can
// fetch any update file in their tenant; CLIENT users only get files on
// client-visible updates of their own linked projects (enforced in the
// service query).

import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/lib/auth";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { getUpdateFileDownload } from "@/server/services/projectUpdates";
import { Role } from "@prisma/client";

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

  const isClient = !isSuper && session.user.roles.includes(Role.CLIENT);
  const download = await getUpdateFileDownload(id, tenant.companyId, {
    clientUserId: isClient ? session.user.id : undefined,
  });
  if (!download) return NextResponse.json({ error: "Not found" }, { status: 404 });

  if (download.handle.kind === "redirect") {
    return NextResponse.redirect(download.handle.url, 302);
  }
  const encodedName = encodeURIComponent(download.name);
  return new Response(new Uint8Array(download.handle.data), {
    headers: {
      "Content-Type": download.mimeType,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodedName}`,
      "Cache-Control": "private, no-store",
    },
  });
}
