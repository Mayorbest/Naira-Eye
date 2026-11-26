import { LABELS, Label } from '../config/denominations';

/**
 * The exported model takes uint8 RGB 224x224 and returns float32 probabilities
 * (softmax is inside the model). This picks the top class.
 * Marked as a worklet so it can run on the camera thread.
 */
export function topClass(probs: Float32Array): { label: Label; confidence: number } {
  'worklet';
  let best = 0;
  for (let i = 1; i < probs.length; i++) {
    if (probs[i]! > probs[best]!) best = i;
  }
  return { label: LABELS[best] ?? 'no_note', confidence: probs[best] ?? 0 };
}

export const MODEL_INPUT_SIZE = 224;
