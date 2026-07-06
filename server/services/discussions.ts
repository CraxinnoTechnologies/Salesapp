// Project discussion log + the project knowledge pack.
//
// Discussion entries are the team's reference trail (client conversations,
// links, files). buildProjectKnowledge() compiles the whole project — details,
// milestones, financials, intake submissions, discussion — into one markdown
// document. That document is what gets exported for a claude.ai Project's
// knowledge and what grounds the in-app "Ask Claude" answers, so both stay
// consistent by construction.

import "server-only";

import { db } from "@/lib/db";
import { buildStorageKey, deleteObject, putObject } from "@/lib/storage/files";
import { APP_STORE_INTAKE, type IntakeSubmission } from "@/lib/intake/app-store-intake";

export class DiscussionServiceError extends Error {
  constructor(
    public code: "NOT_FOUND" | "TOO_LARGE" | "EMPTY",
    message: string,
  ) {
    super(message);
    this.name = "DiscussionServiceError";
  }
}

const MAX_FILE_BYTES = 20 * 1024 * 1024;

async function assertProjectInTenant(projectId: string, companyId: string): Promise<void> {
  const project = await db.$raw.project.findFirst({
    where: { id: projectId, companyId },
    select: { id: true },
  });
  if (!project) throw new DiscussionServiceError("NOT_FOUND", "Project not found in tenant");
}

const entrySelect = {
  id: true,
  body: true,
  url: true,
  fileName: true,
  fileSize: true,
  fileMime: true,
  createdAt: true,
  author: { select: { id: true, name: true } },
} as const;

export async function listDiscussion(projectId: string, companyId: string) {
  await assertProjectInTenant(projectId, companyId);
  return db.$raw.discussionEntry.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    select: entrySelect,
  });
}

export async function addDiscussionEntry(
  projectId: string,
  companyId: string,
  authorId: string,
  input: {
    body: string;
    url?: string | null;
    file?: { name: string; mimeType: string; bytes: Buffer } | null;
  },
) {
  const body = input.body.trim();
  if (!body) throw new DiscussionServiceError("EMPTY", "Write something first");
  await assertProjectInTenant(projectId, companyId);

  let fileFields: { fileName: string; fileKey: string; fileSize: number; fileMime: string } | null =
    null;
  if (input.file && input.file.bytes.length > 0) {
    if (input.file.bytes.length > MAX_FILE_BYTES) {
      throw new DiscussionServiceError("TOO_LARGE", "Files can be at most 20 MB");
    }
    const key = buildStorageKey({
      companyId,
      scope: `projects/${projectId}/discussion`,
      filename: input.file.name,
    });
    await putObject(key, input.file.bytes, input.file.mimeType);
    fileFields = {
      fileName: input.file.name.slice(0, 200),
      fileKey: key,
      fileSize: input.file.bytes.length,
      fileMime: input.file.mimeType.slice(0, 100),
    };
  }

  return db.$raw.discussionEntry.create({
    data: {
      projectId,
      authorId,
      body: body.slice(0, 10_000),
      url: input.url?.trim() || null,
      ...fileFields,
    },
    select: entrySelect,
  });
}

export async function deleteDiscussionEntry(
  id: string,
  companyId: string,
): Promise<void> {
  const entry = await db.$raw.discussionEntry.findFirst({
    where: { id, project: { companyId } },
    select: { id: true, fileKey: true },
  });
  if (!entry) throw new DiscussionServiceError("NOT_FOUND", "Entry not found");
  await db.$raw.discussionEntry.delete({ where: { id: entry.id } });
  if (entry.fileKey) await deleteObject(entry.fileKey);
}

export async function getDiscussionFileDownload(id: string, companyId: string) {
  const entry = await db.$raw.discussionEntry.findFirst({
    where: { id, project: { companyId } },
    select: { fileKey: true, fileName: true, fileMime: true },
  });
  if (!entry?.fileKey) return null;
  const { getObject } = await import("@/lib/storage/files");
  const handle = await getObject(entry.fileKey);
  if (!handle) return null;
  return { handle, name: entry.fileName ?? "file", mimeType: entry.fileMime ?? "application/octet-stream" };
}

// -------- Knowledge pack --------

export async function buildProjectKnowledge(
  projectId: string,
  companyId: string,
): Promise<{ markdown: string; projectName: string }> {
  await assertProjectInTenant(projectId, companyId);

  const project = await db.$raw.project.findUniqueOrThrow({
    where: { id: projectId },
    include: {
      company: { select: { name: true } },
      contact: { select: { name: true, organization: true, email: true } },
      milestones: { orderBy: { order: "asc" } },
      tasks: { select: { title: true, status: true, dueDate: true } },
      members: { include: { user: { select: { name: true } } } },
      linkedQuotes: { select: { quoteNumber: true, status: true, total: true, currency: true, notes: true } },
      linkedInvoices: { select: { invoiceNumber: true, status: true, total: true, currency: true } },
      updates: { orderBy: { postedAt: "desc" }, select: { title: true, body: true, postedAt: true } },
      apps: { select: { name: true, platform: true, status: true, storeUrl: true, formData: true } },
      discussion: {
        orderBy: { createdAt: "asc" },
        select: { body: true, url: true, fileName: true, createdAt: true, author: { select: { name: true } } },
      },
    },
  });

  const lines: string[] = [];
  const push = (s = ""): void => void lines.push(s);

  push(`# Project knowledge: ${project.name}`);
  push();
  push(`- Company: ${project.company.name}`);
  push(`- Client: ${project.contact.name}${project.contact.organization ? ` (${project.contact.organization})` : ""} · ${project.contact.email ?? "no email"}`);
  push(`- Status: ${project.status}`);
  if (project.startDate) push(`- Start date: ${project.startDate.toISOString().slice(0, 10)}`);
  if (project.deliveryDate) push(`- Delivery date: ${project.deliveryDate.toISOString().slice(0, 10)}`);
  if (project.description) {
    push();
    push(`## Description`);
    push(project.description);
  }

  if (project.members.length > 0) {
    push();
    push(`## Team`);
    for (const m of project.members) push(`- ${m.user.name ?? "Unknown"}${m.role ? ` — ${m.role}` : ""}`);
  }

  if (project.milestones.length > 0) {
    push();
    push(`## Milestones`);
    for (const m of project.milestones) {
      push(`- [${m.status}] ${m.title}${m.dueDate ? ` (due ${m.dueDate.toISOString().slice(0, 10)})` : ""}${m.description ? ` — ${m.description}` : ""}`);
    }
  }

  if (project.tasks.length > 0) {
    push();
    push(`## Tasks`);
    for (const t of project.tasks) {
      push(`- [${t.status}] ${t.title}${t.dueDate ? ` (due ${t.dueDate.toISOString().slice(0, 10)})` : ""}`);
    }
  }

  if (project.linkedQuotes.length > 0 || project.linkedInvoices.length > 0) {
    push();
    push(`## Financials`);
    for (const q of project.linkedQuotes) {
      push(`- Quote ${q.quoteNumber}: ${q.status}, ${q.currency} ${q.total}${q.notes ? ` — ${q.notes}` : ""}`);
    }
    for (const inv of project.linkedInvoices) {
      push(`- Invoice ${inv.invoiceNumber}: ${inv.status}, ${inv.currency} ${inv.total}`);
    }
  }

  if (project.apps.length > 0) {
    push();
    push(`## Apps`);
    for (const app of project.apps) {
      push(`### ${app.name} (${app.platform}, ${app.status})`);
      if (app.storeUrl) push(`Store: ${app.storeUrl}`);
      const data = (app.formData ?? {}) as IntakeSubmission;
      for (const section of APP_STORE_INTAKE) {
        const rows = section.fields.filter(
          // Never include the client's demo credentials in exported knowledge.
          (f) => data[f.key] != null && f.key !== "demo_pass",
        );
        if (rows.length === 0) continue;
        push(`- ${section.title}:`);
        for (const f of rows) {
          const v = data[f.key];
          push(`  - ${f.label}: ${Array.isArray(v) ? v.join(", ") : v}`);
        }
      }
    }
  }

  if (project.updates.length > 0) {
    push();
    push(`## Updates`);
    for (const u of project.updates) {
      push(`### ${u.title} (${u.postedAt.toISOString().slice(0, 10)})`);
      push(u.body);
    }
  }

  if (project.discussion.length > 0) {
    push();
    push(`## Discussion log`);
    for (const d of project.discussion) {
      const meta = [d.author.name ?? "Unknown", d.createdAt.toISOString().slice(0, 10)].join(", ");
      push(`- (${meta}) ${d.body}${d.url ? ` [link: ${d.url}]` : ""}${d.fileName ? ` [file: ${d.fileName}]` : ""}`);
    }
  }

  return { markdown: lines.join("\n"), projectName: project.name };
}
