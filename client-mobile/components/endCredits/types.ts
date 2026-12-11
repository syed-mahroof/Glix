// Props every End Credits edition receives (see EditionPlayer).
import type { TheaterYear } from '../../store/listsStore';
import type { YearReview } from '../../store/watchStore';

export interface EditionProps {
  review: YearReview;
  theater?: TheaterYear;
  year: number;
  vol: number;
  look: 0 | 1 | 2;
  tint: string;
  onClose(): void;
  onBreakdown(): void;
}
