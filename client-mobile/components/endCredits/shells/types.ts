import type { CreditCard } from '../../../lib/endCredits';

export interface ShellProps {
  cards: CreditCard[];
  renderCard(kind: CreditCard, index: number, active: boolean): React.ReactNode;
  /** Screen-reader sentence for a card (cardLabel bound to the review). */
  labelFor(kind: CreditCard): string;
  cardMs?: number;
  onIndexChange?(i: number): void;
}
