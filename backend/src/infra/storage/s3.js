import { assertKey, mimeForKey } from './keys.js';

/**
 * Private S3 bucket storage (plan A9, §8.4). Reads go through pre-signed GET URLs only; the bucket
 * itself must block all public access.
 */
export async function createS3Storage({ s3Bucket, region }) {
  const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } =
    await import('@aws-sdk/client-s3');
  const { getSignedUrl } = await import('@aws-sdk/s3-request-presigner');
  const client = new S3Client({ region });

  return {
    driver: 's3',
    async put(key, buffer, mime = mimeForKey(key)) {
      await client.send(
        new PutObjectCommand({
          Bucket: s3Bucket,
          Key: assertKey(key),
          Body: buffer,
          ContentType: mime,
          ServerSideEncryption: 'AES256',
        }),
      );
      return { key };
    },
    async get(key) {
      try {
        const out = await client.send(
          new GetObjectCommand({ Bucket: s3Bucket, Key: assertKey(key) }),
        );
        return Buffer.from(await out.Body.transformToByteArray());
      } catch (err) {
        if (err.name === 'NoSuchKey') return null;
        throw err;
      }
    },
    async getSignedUrl(key, ttlSeconds = 300) {
      return getSignedUrl(client, new GetObjectCommand({ Bucket: s3Bucket, Key: assertKey(key) }), {
        expiresIn: ttlSeconds,
      });
    },
    async delete(key) {
      await client.send(new DeleteObjectCommand({ Bucket: s3Bucket, Key: assertKey(key) }));
    },
    resolveToken: () => null,
    async close() {
      client.destroy();
    },
  };
}
