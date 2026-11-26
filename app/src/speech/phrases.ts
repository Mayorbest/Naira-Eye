import { NoteLabel, NOTE_VALUE } from '../config/denominations';
import { numberToClipIds, clipIdsToText } from './numberWords';

export type Lang = 'en' | 'pcm' | 'yo' | 'ha' | 'ig';

/**
 * An utterance is a list of clip ids to play in order, plus the text used if
 * any clip is missing (then the whole thing is spoken by the phone's TTS).
 */
export interface Utterance {
  clips: string[];
  fallbackText: string;
}

/** Fixed phrases. Each key is also a clip file name: assets/voice/<lang>/<key>.m4a */
const PHRASE_TEXT: Record<Lang, Record<string, string>> = {
  en: {
    naira: 'naira',
    total: 'Total',
    added: 'Added.',
    tap_to_add: 'Tap to add.',
    cleared: 'Total cleared.',
    shake_again: 'Shake again to clear the total.',
    ready: 'Ready. Hold a note in front of the camera.',
    unsure: 'Not sure. Move the note slowly or find more light.',
  },
  pcm: {
    naira: 'naira',
    total: 'Everything don reach',
    added: 'I don add am.',
    tap_to_add: 'Tap make I add am.',
    cleared: 'I don clear the total.',
    shake_again: 'Shake am again make I clear the total.',
    ready: 'I ready. Hold the money for front of camera.',
    unsure: 'I no sure. Move the money small small or find light.',
  },
  // For yo/ha/ig the fallback text is English: phone TTS can't speak these
  // languages offline. The real speech comes from recorded clips.
  yo: {}, ha: {}, ig: {},
};

function phrase(lang: Lang, key: string): Utterance {
  const text = PHRASE_TEXT[lang][key] ?? PHRASE_TEXT.en[key] ?? key;
  return { clips: [key], fallbackText: text };
}

function amount(lang: Lang, value: number): Utterance {
  if (lang === 'en' || lang === 'pcm') {
    const ids = [...numberToClipIds(value), 'naira'];
    return { clips: ids, fallbackText: clipIdsToText(ids) };
  }
  // Native languages: one recorded clip per amount, e.g. "amt_1000".
  // If it isn't recorded, the speaker falls back to TTS for the whole utterance.
  return { clips: [`amt_${value}`], fallbackText: `${value} naira` };
}

function join(...parts: Utterance[]): Utterance {
  return {
    clips: parts.flatMap((p) => p.clips),
    fallbackText: parts.map((p) => p.fallbackText).join(' '),
  };
}

export const say = {
  note: (lang: Lang, label: NoteLabel) =>
    join(amount(lang, NOTE_VALUE[label]), phrase(lang, 'tap_to_add')),
  added: (lang: Lang, total: number) =>
    join(phrase(lang, 'added'), phrase(lang, 'total'), amount(lang, total)),
  total: (lang: Lang, total: number) => join(phrase(lang, 'total'), amount(lang, total)),
  cleared: (lang: Lang) => phrase(lang, 'cleared'),
  shakeAgain: (lang: Lang) => phrase(lang, 'shake_again'),
  ready: (lang: Lang) => phrase(lang, 'ready'),
  unsure: (lang: Lang) => phrase(lang, 'unsure'),
};
