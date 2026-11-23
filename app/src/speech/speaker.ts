import * as Speech from 'expo-speech';
import { createAudioPlayer, setAudioModeAsync, AudioPlayer } from 'expo-audio';
import { CLIPS } from './clips.generated';
import { Lang, Utterance } from './phrases';

/**
 * Speaks an utterance using recorded native-speaker clips when we have every
 * clip it needs, otherwise the phone's offline TTS.
 *
 * New speech always interrupts old speech. For a blind user the latest
 * information is the one that matters; a queue of stale announcements is
 * confusing and slow.
 */
export class Speaker {
  private player: AudioPlayer | null = null;
  private token = 0; // bumps on every new utterance so old loops stop

  constructor(public lang: Lang = 'pcm') {}

  async init() {
    await setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false });
    this.player = createAudioPlayer(null);
  }

  dispose() {
    this.player?.remove();
    this.player = null;
  }

  stop() {
    this.token++;
    this.player?.pause();
    void Speech.stop();
  }

  speak(u: Utterance) {
    this.stop();
    const my = this.token;
    const bank = CLIPS[this.lang] ?? {};
    const sources = u.clips.map((id) => bank[id]);
    const haveAll = this.player != null && sources.every((s) => s != null);

    if (!haveAll) {
      // Missing clips: speak the whole sentence with TTS so it never sounds half-recorded.
      Speech.speak(u.fallbackText, { language: 'en-NG', rate: 0.95 });
      return;
    }
    void this.playSequence(sources as number[], my);
  }

  private async playSequence(sources: number[], my: number) {
    const player = this.player!;
    for (const src of sources) {
      if (my !== this.token) return;
      await new Promise<void>((resolve) => {
        const sub = player.addListener('playbackStatusUpdate', (s) => {
          if (s.didJustFinish || my !== this.token) {
            sub.remove();
            resolve();
          }
        });
        player.replace(src);
        player.play();
      });
    }
  }
}
