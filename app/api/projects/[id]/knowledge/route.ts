// Downloads the project's Claude knowledge pack — a single markdown document
// compiling project details, milestones, financials, intake submissions, and
// the discussion log. Upload it to a claude.ai Project's knowledge so Claude
// there is grounded in this project's data.

import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/lib/auth";
import { resolveTenantFromRequest } from "@/lib/tenant-resolve";
import { buildProjectKnowledge, DiscussionServiceError } from "@/server/services/discussions";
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

  try {
    const { markdown, projectName } = await buildProjectKnowledge(id, tenant.companyId);
    const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return new Response(markdown, {
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${slug || "project"}-knowledge.md`)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    if (err instanceof DiscussionServiceError) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    throw err;
  }
}
