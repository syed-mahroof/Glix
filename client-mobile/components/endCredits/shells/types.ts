import type { CreditCard } from '../../../lib/endCredits';

export interface ShellProps {
  cards: CreditCard[];
  renderCard(kind: CreditCard, index: number, active: boolean, playing?: boolean): React.ReactNode;
  /** Screen-reader sentence for a card (cardLabel bound to the review). */
  labelFor(kind: CreditCard): string;
  /** Cards with their own buttons are not grouped into one accessible element. Default: the finale. */
  interactive?(kind: CreditCard): boolean;
  cardMs?: number;
  onIndexChange?(i: number): void;
  /** Story shell: a held press reports its finger point, null on release. */
  onHold?(p: { x: number; y: number } | null): void;
  /** Paging and scrolling shells: cards with a list or chart to hold. Absent = holding does nothing. */
  holdable?(kind: CreditCard): boolean;
  /** Story shell: show the prev / pause / next deck. */
  deck?: boolean;
}

export const isFinale = (k: CreditCard) => k === 'finale';
