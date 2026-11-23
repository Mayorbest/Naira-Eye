import { test } from 'node:test';
import assert from 'node:assert/strict';
import { numberToClipIds, clipIdsToText } from '../src/speech/numberWords';
import { Stabilizer } from '../src/ml/stabilizer';

const words = (n: number) => clipIdsToText(numberToClipIds(n));

test('amounts read naturally', () => {
  assert.equal(words(3500), 'three thousand five hundred');
  assert.equal(words(1000), 'one thousand');
  assert.equal(words(1050), 'one thousand fifty');
  assert.equal(words(125), 'one hundred and twenty five');
  assert.equal(words(2_000_000), 'two million');
  assert.equal(words(0), 'zero');
});

test('one steady note is announced exactly once', () => {
  const s = new Stabilizer();
  const events = Array.from({ length: 30 }, () => s.push('n1000', 0.95)).filter(Boolean);
  assert.deepEqual(events.map((e) => e!.type), ['note']);
});

test('flicker and low confidence never announce', () => {
  const s = new Stabilizer();
  const seq = ['n500', 'n1000', 'n500', 'n1000', 'n500', 'n1000', 'n500'] as const;
  assert.equal(seq.map((l) => s.push(l, 0.9)).filter(Boolean).length, 0);
  const s2 = new Stabilizer();
  assert.equal(Array.from({ length: 20 }, () => s2.push('n200', 0.5)).filter(Boolean).length, 0);
});

test('same note again only after it is taken away', () => {
  const s = new Stabilizer();
  for (let i = 0; i < 10; i++) s.push('n500', 0.9);
  for (let i = 0; i < 5; i++) s.push('no_note', 0.99);
  const again = Array.from({ length: 10 }, () => s.push('n500', 0.9)).filter((e) => e?.type === 'note');
  assert.equal(again.length, 1);
});
