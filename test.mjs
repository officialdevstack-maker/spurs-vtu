import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

const c = new S3Client({
  region: "us-east-005",
  endpoint: "https://s3.us-east-005.backblazeb2.com",
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});
await c.send(new PutObjectCommand({ Bucket: process.env.S3_BUCKET, Key: "uploads/test.txt", Body: "hi" }));
console.log("write ok");