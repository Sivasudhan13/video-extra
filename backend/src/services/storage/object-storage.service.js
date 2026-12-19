const fs = require('fs');
const { pipeline } = require('stream/promises');
const {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} = require('@aws-sdk/client-s3');
const env = require('../../config/env');

let s3Client = null;

function isS3Enabled() {
  return (
    env.storage.provider === 's3' &&
    Boolean(env.storage.bucket) &&
    Boolean(env.storage.accessKeyId) &&
    Boolean(env.storage.secretAccessKey)
  );
}

function getS3Client() {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.storage.region || 'auto',
      endpoint: env.storage.endpoint || undefined,
      credentials: {
        accessKeyId: env.storage.accessKeyId,
        secretAccessKey: env.storage.secretAccessKey,
      },
      forcePathStyle: false,
    });
  }
  return s3Client;
}

async function uploadLocalFileToObjectStorage(localPath, key, contentType = 'application/octet-stream') {
  if (!isS3Enabled()) return null;
  const client = getS3Client();
  const body = fs.createReadStream(localPath);
  await client.send(
    new PutObjectCommand({
      Bucket: env.storage.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );
  return key;
}

async function downloadObjectToFile(key, destPath) {
  if (!isS3Enabled() || !key) {
    throw new Error('Object storage not enabled or missing key');
  }
  const client = getS3Client();
  const response = await client.send(
    new GetObjectCommand({
      Bucket: env.storage.bucket,
      Key: key,
    })
  );
  await pipeline(response.Body, fs.createWriteStream(destPath));
  return destPath;
}

async function getObjectReadStream(key, rangeHeader = null) {
  const client = getS3Client();
  const params = {
    Bucket: env.storage.bucket,
    Key: key,
  };
  if (rangeHeader) {
    params.Range = rangeHeader;
  }
  const response = await client.send(new GetObjectCommand(params));
  return {
    stream: response.Body,
    contentLength: response.ContentLength,
    contentRange: response.ContentRange,
    contentType: response.ContentType,
  };
}

async function deleteObjectFromStorage(key) {
  if (!isS3Enabled() || !key) return;
  try {
    const client = getS3Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: env.storage.bucket,
        Key: key,
      })
    );
  } catch (err) {
    console.warn(`[ObjectStorage] Failed to delete ${key}:`, err.message);
  }
}

module.exports = {
  isS3Enabled,
  uploadLocalFileToObjectStorage,
  downloadObjectToFile,
  getObjectReadStream,
  deleteObjectFromStorage,
};
