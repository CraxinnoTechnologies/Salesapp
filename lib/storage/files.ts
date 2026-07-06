// Attachment byte storage with a provider seam: Cloudflare R2 when the R2_*
// env vars are set, otherwise a local-disk fallback (.uploads/, gitignored)
// so uploads work in dev without any cloud setup. Callers never branch —
// they put bytes and ask for a download, and get either a signed R2 URL to
// redirect to or a local stream to serve.

import "server-only";

import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dirname, normalize, resolve, sep } from "node:path";

import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const LOCAL_ROOT = resolve(process.cwd(), ".uploads");

let cached: S3Client | null = null;

function r2Env() {
  return {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucket: process.env.R2_BUCKET,
  };
}

function r2Client(): S3Client | null {
  const env = r2Env();
  if (!env.accountId || !env.accessKeyId || !env.secretAccessKey || !env.bucket) return null;
  cached ??= new S3Client({
    region: "auto",
    endpoint: `https://${env.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.accessKeyId, secretAccessKey: env.secretAccessKey },
  });
  return cached;
}

export function buildStorageKey(parts: {
  companyId: string;
  scope: string; // e.g. "quotes/<id>"
  filename: string;
}): string {
  const safeName = parts.filename.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  const id = randomBytes(8).toString("base64url");
  return `${parts.companyId}/${parts.scope}/${id}-${safeName}`;
}

// Local keys are storage keys joined under LOCAL_ROOT. Resolve + verify the
// prefix so a hostile key ("../../etc/passwd") can never escape the root.
function localPath(key: string): string {
  const path = resolve(LOCAL_ROOT, normalize(key));
  if (!path.startsWith(LOCAL_ROOT + sep)) throw new Error("Invalid storage key");
  return path;
}

export async function putObject(key: string, bytes: Buffer, contentType: string): Promise<void> {
  const r2 = r2Client();
  if (r2) {
    await r2.send(
      new PutObjectCommand({
        Bucket: r2Env().bucket,
        Key: key,
        Body: bytes,
        ContentType: contentType,
      }),
    );
    return;
  }
  const path = localPath(key);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
}

export type DownloadHandle =
  | { kind: "redirect"; url: string } // R2 signed URL
  | { kind: "bytes"; data: Buffer }; // local disk

export async function getObject(key: string): Promise<DownloadHandle | null> {
  const r2 = r2Client();
  if (r2) {
    const url = await getSignedUrl(
      r2,
      new GetObjectCommand({ Bucket: r2Env().bucket, Key: key }),
      { expiresIn: 300 },
    );
    return { kind: "redirect", url };
  }
  try {
    return { kind: "bytes", data: await readFile(localPath(key)) };
  } catch {
    return null;
  }
}

export async function deleteObject(key: string): Promise<void> {
  const r2 = r2Client();
  if (r2) {
    // R2 object cleanup is deferred to a background job (Phase 6) — same
    // policy as project files.
    return;
  }
  try {
    await unlink(localPath(key));
  } catch {
    // Already gone — deleting the DB row is what matters.
  }
}
