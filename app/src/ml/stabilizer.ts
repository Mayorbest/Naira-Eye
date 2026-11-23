import { Label } from '../config/denominations';

/**
 * Turns a noisy stream of per-frame predictions into calm, trustworthy events.
 *
 * Why: a blind user can't see a flickering label. If we spoke every frame we'd
 * say "₦500… ₦1000… ₦500" while the note is moving. So we only announce a note
 * once it has won a clear majority of recent confident frames, and we don't
 * announce the same note again until the camera has seen "no note" for a while
 * (i.e. the user moved the note away). That second rule is what stops one note
 * being counted twice.
 */
export interface StabilizerOptions {
  windowSize: number; // how many recent frames to vote over
  minVotes: number; // how many of them must agree
  minConfidence: number; // frames below this count as "unsure"
  clearFrames: number; // consecutive empty frames before the same note can be announced again
}

export const DEFAULT_STABILIZER: StabilizerOptions = {
  windowSize: 7,
  minVotes: 5,
  minConfidence: 0.75,
  clearFrames: 4,
};

export type StabilizerEvent =
  | { type: 'note'; label: Label; confidence: number }
  | { type: 'cleared' }
  | null;

export class Stabilizer {
  private history: Array<{ label: Label | 'unsure'; confidence: number }> = [];
  private announced: Label | null = null;
  private emptyStreak = 0;

  constructor(private opts: StabilizerOptions = DEFAULT_STABILIZER) {}

  reset() {
    this.history = [];
    this.announced = null;
    this.emptyStreak = 0;
  }

  push(label: Label, confidence: number): StabilizerEvent {
    const entry =
      confidence >= this.opts.minConfidence
        ? { label, confidence }
        : { label: 'unsure' as const, confidence };
    this.history.push(entry);
    if (this.history.length > this.opts.windowSize) this.history.shift();

    // Track how long the frame has been empty, to re-arm announcements.
    if (entry.label === 'no_note') {
      this.emptyStreak++;
      if (this.emptyStreak >= this.opts.clearFrames && this.announced !== null) {
        this.announced = null;
        return { type: 'cleared' };
      }
      return null;
    }
    if (entry.label !== 'unsure') this.emptyStreak = 0;

    // Majority vote among confident note frames.
    const counts = new Map<Label, { n: number; conf: number }>();
    for (const h of this.history) {
      if (h.label === 'unsure' || h.label === 'no_note') continue;
      const c = counts.get(h.label) ?? { n: 0, conf: 0 };
      c.n++;
      c.conf += h.confidence;
      counts.set(h.label, c);
    }
    let best: Label | null = null;
    let bestN = 0;
    let bestConf = 0;
    for (const [l, c] of counts) {
      if (c.n > bestN) {
        best = l;
        bestN = c.n;
        bestConf = c.conf / c.n;
      }
    }
    if (best && bestN >= this.opts.minVotes && best !== this.announced) {
      this.announced = best;
      return { type: 'note', label: best, confidence: bestConf };
    }
    return null;
  }
}
