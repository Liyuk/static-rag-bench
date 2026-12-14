import type { Embedder, PassageRecord, VectorSyncManifest } from '../types.ts';

export const VECTOR_SYNC_MANIFEST_VERSION = 1;

export interface VectorSyncPlan {
  upsert: PassageRecord[];
  deleteIds: string[];
  unchangedCount: number;
  fingerprintMismatch: boolean;
  manifest: VectorSyncManifest;
}

export function planVectorSync(
  passages: PassageRecord[],
  embedderMeta: Pick<Embedder, 'provider' | 'model' | 'dimensions' | 'fingerprint'>,
  previousManifest?: VectorSyncManifest,
  indexName?: string,
): VectorSyncPlan {
  const seen = new Map<string, PassageRecord>();
  for (const passage of passages) {
    if (seen.has(passage.id)) {
      throw new Error(`Duplicate passage vector id detected: ${passage.id}`);
    }
    seen.set(passage.id, passage);
  }

  const hasPrevious = Boolean(previousManifest && typeof previousManifest.passages === 'object');
  const fingerprintMatches =
    previousManifest?.version === VECTOR_SYNC_MANIFEST_VERSION &&
    previousManifest.providerModelFingerprint === embedderMeta.fingerprint;

  const fingerprintMismatch = Boolean(hasPrevious && !fingerprintMatches);
  const previousPassages = fingerprintMatches ? previousManifest!.passages : {};

  const upsert: PassageRecord[] = [];
  let unchangedCount = 0;

  for (const passage of seen.values()) {
    const prev = previousPassages[passage.id];
    if (prev && prev.contentHash === passage.contentHash) {
      unchangedCount += 1;
    } else {
      upsert.push(passage);
    }
  }

  const allPreviousIds = previousManifest?.passages ? Object.keys(previousManifest.passages) : [];
  const deleteIds = allPreviousIds.filter((id) => !seen.has(id));

  const manifest: VectorSyncManifest = {
    version: VECTOR_SYNC_MANIFEST_VERSION,
    provider: embedderMeta.provider,
    model: embedderMeta.model,
    dimensions: embedderMeta.dimensions,
    providerModelFingerprint: embedderMeta.fingerprint,
    ...(indexName ? { indexName } : {}),
    passages: Object.fromEntries(
      [...seen.values()].map((passage) => [
        passage.id,
        {
          url: passage.documentUrl,
          locale: passage.locale,
          passageIndex: passage.passageIndex,
          contentHash: passage.contentHash,
        },
      ]),
    ),
  };

  return {
    upsert,
    deleteIds,
    unchangedCount,
    fingerprintMismatch,
    manifest,
  };
}
