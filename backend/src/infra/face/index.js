/**
 * Face comparison adapter (plan A10). The result is ADVISORY ONLY: it is stored as a score for the
 * admin reviewer and never approves anything by itself. No biometric template is ever stored.
 *
 * `compare(sourceBuffer, targetBuffer) → { similarity }` where similarity is 0–100, or
 * `{ similarity: null }` when the driver is `none`.
 */

export function createNoFaceMatcher() {
  return {
    driver: 'none',
    enabled: false,
    async compare() {
      return { similarity: null };
    },
    async close() {},
  };
}

export async function createRekognitionFaceMatcher({ region }) {
  const { RekognitionClient, CompareFacesCommand } = await import('@aws-sdk/client-rekognition');
  const client = new RekognitionClient({ region });
  return {
    driver: 'rekognition',
    enabled: true,
    async compare(sourceBuffer, targetBuffer) {
      const out = await client.send(
        new CompareFacesCommand({
          SourceImage: { Bytes: sourceBuffer },
          TargetImage: { Bytes: targetBuffer },
          SimilarityThreshold: 0,
        }),
      );
      const best = Math.max(0, ...(out.FaceMatches ?? []).map((match) => match.Similarity ?? 0));
      return { similarity: Math.round(best * 100) / 100 };
    },
    async close() {
      client.destroy();
    },
  };
}

/** @param {object} config `env.faceMatch` plus `region`. */
export async function createFaceMatcher(config) {
  if (config.driver === 'rekognition') return createRekognitionFaceMatcher(config);
  return createNoFaceMatcher();
}
