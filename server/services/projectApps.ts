// Apps under a project + their client intake flow.
//
// Like milestones/tasks, ProjectApp is tenant-scoped via Project — team-side
// functions take companyId from the resolved tenant context and assert the
// project (or app) belongs to it before touching anything. The two public
// functions at the bottom are token-addressed (no auth) and only ever read /
// write the one row matching the unguessable shareToken.

import "server-only";

import { randomBytes } from "node:crypto";

import { db } from "@/lib/db";
import {
  missingRequiredFields,
  sanitizeSubmission,
  type IntakeSubmission,
} from "@/lib/intake/app-store-intake";
import { AppPlatform, ProjectAppStatus, type Prisma } from "@prisma/client";

export class ProjectAppServiceError extends Error {
  constructor(
    public code: "NOT_FOUND" | "LOCKED",
    message: string,
  ) {
    super(message);
    this.name = "ProjectAppServiceError";
  }
}

function shareToken(): string {
  return randomBytes(24).toString("base64url");
}

async function assertProjectInTenant(projectId: string, companyId: string): Promise<void> {
  const project = await db.$raw.project.findFirst({
    where: { id: projectId, companyId },
    select: { id: true },
  });
  if (!project) throw new ProjectAppServiceError("NOT_FOUND", "Project not found in tenant");
}

async function assertAppInTenant(appId: string, companyId: string): Promise<void> {
  const app = await db.$raw.projectApp.findFirst({
    where: { id: appId, project: { companyId } },
    select: { id: true },
  });
  if (!app) throw new ProjectAppServiceError("NOT_FOUND", "App not found in tenant");
}

const appSummarySelect = {
  id: true,
  name: true,
  platform: true,
  status: true,
  shareToken: true,
  storeUrl: true,
  submittedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ProjectAppSelect;

export async function listProjectApps(projectId: string, companyId: string) {
  await assertProjectInTenant(projectId, companyId);
  return db.$raw.projectApp.findMany({
    where: { projectId },
    orderBy: { createdAt: "asc" },
    select: { ...appSummarySelect, formData: true },
  });
}

export async function createProjectApp(
  projectId: string,
  companyId: string,
  input: { name: string; platform: AppPlatform },
) {
  await assertProjectInTenant(projectId, companyId);
  return db.$raw.projectApp.create({
    data: {
      projectId,
      name: input.name.trim(),
      platform: input.platform,
      shareToken: shareToken(),
    },
    select: appSummarySelect,
  });
}

export async function deleteProjectApp(appId: string, companyId: string): Promise<void> {
  await assertAppInTenant(appId, companyId);
  await db.$raw.projectApp.delete({ where: { id: appId } });
}

export async function setProjectAppStatus(
  appId: string,
  companyId: string,
  status: ProjectAppStatus,
) {
  await assertAppInTenant(appId, companyId);
  return db.$raw.projectApp.update({
    where: { id: appId },
    data: { status },
    select: appSummarySelect,
  });
}

/** Set (or clear, with null) the live App Store / Play Store listing URL. */
export async function setStoreUrl(appId: string, companyId: string, storeUrl: string | null) {
  await assertAppInTenant(appId, companyId);
  return db.$raw.projectApp.update({
    where: { id: appId },
    data: { storeUrl },
    select: appSummarySelect,
  });
}

/** Invalidate the current link and mint a fresh one. */
export async function regenerateShareToken(appId: string, companyId: string) {
  await assertAppInTenant(appId, companyId);
  return db.$raw.projectApp.update({
    where: { id: appId },
    data: { shareToken: shareToken() },
    select: appSummarySelect,
  });
}

// -------- Public (token-addressed, no auth) --------

export async function getProjectAppByToken(token: string) {
  if (!token) return null;
  return db.$raw.projectApp.findUnique({
    where: { shareToken: token },
    select: {
      id: true,
      name: true,
      platform: true,
      status: true,
      formData: true,
      submittedAt: true,
      project: {
        select: {
          name: true,
          company: { select: { name: true } },
        },
      },
    },
  });
}

/**
 * Client submission. Sanitizes against the intake definition (unknown keys
 * dropped, sizes capped), overwrites formData, and marks the app SUBMITTED
 * when every required field is present — otherwise it stays PENDING so the
 * team can see a partial save. Locked once the team marks it COMPLETED.
 */
export async function submitIntakeByToken(
  token: string,
  raw: unknown,
): Promise<{ complete: boolean; missing: number }> {
  const app = await db.$raw.projectApp.findUnique({
    where: { shareToken: token },
    select: { id: true, status: true },
  });
  if (!app) throw new ProjectAppServiceError("NOT_FOUND", "This link is no longer valid");
  if (app.status === ProjectAppStatus.COMPLETED) {
    throw new ProjectAppServiceError(
      "LOCKED",
      "This intake has been finalised — contact your project team to make changes",
    );
  }

  const data: IntakeSubmission = sanitizeSubmission(raw);
  const missing = missingRequiredFields(data);
  const complete = missing.length === 0;

  await db.$raw.projectApp.update({
    where: { id: app.id },
    data: {
      formData: data,
      submittedAt: new Date(),
      status: complete ? ProjectAppStatus.SUBMITTED : ProjectAppStatus.PENDING,
    },
  });

  return { complete, missing: missing.length };
}
