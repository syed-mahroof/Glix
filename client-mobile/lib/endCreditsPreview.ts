// Dev/preview-only URL overrides for /end-credits:
// ?edition=terrain&look=2 forces an edition/look, ?sample=1|worst plays fixtures.

import { EDITIONS, type Edition } from './endCredits';

export interface PreviewOverride { edition?: Edition; look?: 0 | 1 | 2; sample: 'full' | 'worst' | null }

export const previewAllowed = () => __DEV__ || process.env.EXPO_PUBLIC_END_CREDITS_PREVIEW === '1';

export function previewOverride(params: Record<string, string | undefined>, allowed: boolean): PreviewOverride | null {
  if (!allowed) return null;
  const edition = EDITIONS.find((e) => e === params.edition);
  const look = (['0', '1', '2'] as const).indexOf(params.look as any);
  const sample = params.sample === '1' ? 'full' : params.sample === 'worst' ? 'worst' : null;
  if (!edition && look < 0 && !sample) return null;
  return { edition, look: look < 0 ? undefined : (look as 0 | 1 | 2), sample };
}
