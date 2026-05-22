// Cloudflare R2 client. R2 is S3-compatible — uses @aws-sdk/client-s3 with
// the R2 endpoint. Env-gated like Stripe/Resend: with R2_* vars absent, the
// helpers return null and the upload endpoint short-circuits to 503.
//
// Object key scheme: `${companyId}/projects/${projectId}/${randomId}-${filename}`.
// Keeping companyId at the top makes per-tenant retention/deletion trivial.

import "server-only";

import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomBytes } from "node:crypto";

let cached: S3Client | null = null;

function r2Env() {
  return {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucket: process.env.R2_BUCKET,
  };
}

export function isR2Configured(): boolean {
  const e = r2Env();
  return Boolean(e.accountId && e.accessKeyId && e.secretAccessKey && e.bucket);
}

function client(): S3Client | null {
  if (cached) return cached;
  const env = r2Env();
  if (!isR2Configured()) return null;
  cached = new S3Client({
    region: "auto",
    endpoint: `https://${env.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.accessKeyId!,
      secretAccessKey: env.secretAccessKey!,
    },
  });
  return cached;
}

export function buildObjectKey(input: {
  companyId: string;
  projectId: string;
  filename: string;
}): string {
  const safeName = input.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  const id = randomBytes(8).toString("base64url");
  return `${input.companyId}/projects/${input.projectId}/${id}-${safeName}`;
}

export type SignedUploadUrlInput = {
  key: string;
  contentType: string;
  expiresInSeconds?: number;
};

export async function getSignedUploadUrl(input: SignedUploadUrlInput): Promise<string | null> {
  const c = client();
  if (!c) return null;
  const env = r2Env();
  const cmd = new PutObjectCommand({
    Bucket: env.bucket,
    Key: input.key,
    ContentType: input.contentType,
  });
  return getSignedUrl(c, cmd, { expiresIn: input.expiresInSeconds ?? 300 });
}

export async function getSignedDownloadUrl(key: string, expiresInSeconds = 300): Promise<string | null> {
  const c = client();
  if (!c) return null;
  const env = r2Env();
  const cmd = new GetObjectCommand({ Bucket: env.bucket, Key: key });
  return getSignedUrl(c, cmd, { expiresIn: expiresInSeconds });
}
