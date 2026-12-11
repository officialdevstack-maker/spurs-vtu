import "server-only";

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { APK_MIME } from "@/lib/downloads";
import { backblazeRegionFromEndpoint } from "@/lib/storage-region";

let client: S3Client | null = null;

function getClient(): S3Client {
  if (client) return client;
  const { S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY } = process.env;
  if (!S3_ENDPOINT || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY) {
    throw new Error("File storage is not configured");
  }

  client = new S3Client({
    region: backblazeRegionFromEndpoint(S3_ENDPOINT) ?? process.env.S3_REGION ?? "auto",
    endpoint: S3_ENDPOINT,
    credentials: { accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}

function getBucket(): string {
  const name = process.env.S3_BUCKET;
  if (!name) throw new Error("File storage is not configured");
  return name;
}

export function presignApkUpload(key: string): Promise<string> {
  return getSignedUrl(
    getClient(),
    new PutObjectCommand({ Bucket: getBucket(), Key: key, ContentType: APK_MIME }),
    { expiresIn: 900 },
  );
}

export function presignApkDownload(key: string, filename: string): Promise<string> {
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({
      Bucket: getBucket(),
      Key: key,
      ResponseContentType: APK_MIME,
      ResponseContentDisposition: `attachment; filename="${filename}"`,
    }),
    { expiresIn: 300 },
  );
}

export async function inspectApkObject(key: string): Promise<{ size: number; contentType: string | null } | null> {
  try {
    const head = await getClient().send(new HeadObjectCommand({ Bucket: getBucket(), Key: key }));
    return { size: Number(head.ContentLength ?? 0), contentType: head.ContentType ?? null };
  } catch (error) {
    if (error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404) return null;
    throw error;
  }
}

export async function promoteApkObject(sourceKey: string, destinationKey: string): Promise<void> {
  await getClient().send(
    new CopyObjectCommand({
      Bucket: getBucket(),
      Key: destinationKey,
      CopySource: `${getBucket()}/${sourceKey}`,
      ContentType: APK_MIME,
      MetadataDirective: "REPLACE",
    }),
  );
}

export async function removeObject(key: string): Promise<void> {
  await getClient().send(new DeleteObjectCommand({ Bucket: getBucket(), Key: key }));
}
