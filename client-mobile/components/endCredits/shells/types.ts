import type { CreditCard } from '../../../lib/endCredits';

export interface ShellProps {
  cards: CreditCard[];
  renderCard(kind: CreditCard, index: number, active: boolean): React.ReactNode;
  /** Screen-reader sentence for a card (cardLabel bound to the review). */
  labelFor(kind: CreditCard): string;
  /** Cards with their own buttons are not grouped into one accessible element. Default: the finale. */
  interactive?(kind: CreditCard): boolean;
  cardMs?: number;
  onIndexChange?(i: number): void;
}

export const isFinale = (k: CreditCard) => k === 'finale';
