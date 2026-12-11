// // Usage:
// //   B2_KEY_ID=... B2_APP_KEY=... node scripts/set-b2-cors.mjs
// //   B2_BUCKETS=app-1,spurs-bucket-2 B2_KEY_ID=... B2_APP_KEY=... node scripts/set-b2-cors.mjs
// // PowerShell:
// //   $env:B2_KEY_ID = "..."; $env:B2_APP_KEY = "..."; node scripts\set-b2-cors.mjs
// //   $env:B2_BUCKETS = "app-1,spurs-bucket-2"; node scripts\set-b2-cors.mjs
// // Requires a key with listBuckets and writeBuckets capabilities.
// // This replaces existing bucket CORS rules; add every required origin before running.

// const keyId = process.env.B2_KEY_ID;
// const appKey = process.env.B2_APP_KEY;
// const bucketNames = (process.env.B2_BUCKETS || process.env.S3_BUCKET || "spurs-bucket-2")
//   .split(",")
//   .map((name) => name.trim())
//   .filter(Boolean);

// if (!keyId || !appKey || bucketNames.length === 0) {
//   console.error("Set B2_KEY_ID, B2_APP_KEY, and at least one bucket name.");
//   process.exit(1);
// }

// const corsRules = [
//   {
//     corsRuleName: "vercel-apk-upload",
//     allowedOrigins: ["*"],
//     allowedOperations: ["s3_put", "s3_get", "s3_head"],
//     allowedHeaders: ["content-type", "x-amz-*"],
//     exposeHeaders: ["ETag"],
//     maxAgeSeconds: 3600,
//   },
// ];

// async function b2(url, init) {
//   const res = await fetch(url, init);
//   const body = await res.json();
//   if (!res.ok) throw new Error(`${res.status} ${body.code}: ${body.message}`);
//   return body;
// }

// const auth = await b2("https://api.backblazeb2.com/b2api/v3/b2_authorize_account", {
//   headers: {
//     Authorization: `Basic ${Buffer.from(`${keyId}:${appKey}`).toString("base64")}`,
//   },
// });
// const apiUrl = auth.apiInfo.storageApi.apiUrl;
// const headers = {
//   Authorization: auth.authorizationToken,
//   "Content-Type": "application/json",
// };

// const { buckets } = await b2(`${apiUrl}/b2api/v3/b2_list_buckets`, {
//   method: "POST",
//   headers,
//   body: JSON.stringify({ accountId: auth.accountId }),
// });

// for (const bucketName of bucketNames) {
//   const bucket = buckets.find((candidate) => candidate.bucketName === bucketName);
//   if (!bucket) throw new Error(`Bucket "${bucketName}" not found for this key.`);

//   const updated = await b2(`${apiUrl}/b2api/v3/b2_update_bucket`, {
//     method: "POST",
//     headers,
//     body: JSON.stringify({
//       accountId: auth.accountId,
//       bucketId: bucket.bucketId,
//       corsRules,
//     }),
//   });

//   console.log("CORS rules now set on", updated.bucketName);
//   console.log(JSON.stringify(updated.corsRules, null, 2));
// }

import { S3Client, PutBucketCorsCommand, GetBucketCorsCommand } from "@aws-sdk/client-s3";

const keyId = process.env.S3_ACCESS_KEY_ID;
const appKey = process.env.S3_SECRET_ACCESS_KEY;
const Bucket = process.env.S3_BUCKET || "spurs-bucket-2";

if (!keyId || !appKey) {
  console.error("Set S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.");
  process.exit(1);
}

const client = new S3Client({
  region: "us-east-005",
  endpoint: "https://s3.us-east-005.backblazeb2.com",
  credentials: {
    accessKeyId: keyId,
    secretAccessKey: appKey,
  },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

await client.send(
  new PutBucketCorsCommand({
    Bucket,
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedOrigins: ["https://spurs-vtu.vercel.app", "http://localhost:3700"],
          AllowedMethods: ["PUT", "GET", "HEAD"],
          AllowedHeaders: ["content-type", "x-amz-*"],
          ExposeHeaders: ["ETag"],
          MaxAgeSeconds: 3600,
        },
      ],
    },
  }),
);

const { CORSRules } = await client.send(new GetBucketCorsCommand({ Bucket }));
console.log(JSON.stringify(CORSRules, null, 2));