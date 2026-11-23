/**
 * Class labels the note model can output.
 *
 * ORDER MATTERS: this must match ml/labels.json exactly (the Python export
 * writes that file). `npm run check-labels` fails if they drift apart.
 *
 * Old and redesigned (2022) ₦200/₦500/₦1000 notes share a class: the value is
 * what matters to the user, and the model learns both designs.
 */
export const LABELS = [
  'n5',
  'n10',
  'n20',
  'n50',
  'n100',
  'n200',
  'n500',
  'n1000',
  'no_note',
] as const;

export type Label = (typeof LABELS)[number];
export type NoteLabel = Exclude<Label, 'no_note'>;

export const NOTE_VALUE: Record<NoteLabel, number> = {
  n5: 5,
  n10: 10,
  n20: 20,
  n50: 50,
  n100: 100,
  n200: 200,
  n500: 500,
  n1000: 1000,
};

export function isNote(label: Label): label is NoteLabel {
  return label !== 'no_note';
}

/** "₦3,500" for the on-screen text (sighted helpers, demo video). */
export function formatNaira(amount: number): string {
  return '₦' + amount.toLocaleString('en-NG');
}
