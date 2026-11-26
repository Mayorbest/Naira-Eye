import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityActionEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Camera,
  runAtTargetFps,
  useCameraDevice,
  useCameraFormat,
  useCameraPermission,
  useFrameProcessor,
} from 'react-native-vision-camera';
import { useTensorflowModel } from 'react-native-fast-tflite';
import { useResizePlugin } from 'vision-camera-resize-plugin';
import { Worklets } from 'react-native-worklets-core';
import { NitroModules } from 'react-native-nitro-modules';

import { formatNaira, isNote, Label, NoteLabel, NOTE_VALUE } from '../config/denominations';
import { MODEL_INPUT_SIZE, topClass } from '../ml/postprocess';
import { Stabilizer } from '../ml/stabilizer';
import { Speaker } from '../speech/speaker';
import { Lang, say } from '../speech/phrases';
import { useShake } from '../hooks/useShake';

const LANGS: Array<{ code: Lang; name: string }> = [
  { code: 'pcm', name: 'Pidgin' },
  { code: 'en', name: 'English' },
  { code: 'yo', name: 'Yorùbá' },
  { code: 'ha', name: 'Hausa' },
  { code: 'ig', name: 'Igbo' },
];

const DARK_LEVEL = 45; // average pixel brightness (0-255) below which we switch the torch on
const DARK_FRAMES = 6; // ~1.2s of darkness at 5 fps before reacting

export default function NoteReaderScreen() {
  const { hasPermission, requestPermission } = useCameraPermission();
  const device = useCameraDevice('back');
  // Low resolution is enough for a 224px model and keeps cheap phones cool.
  const format = useCameraFormat(device, [{ videoResolution: { width: 640, height: 480 } }, { fps: 15 }]);

  const [langIdx, setLangIdx] = useState(0);
  const lang = LANGS[langIdx]!.code;
  const [current, setCurrent] = useState<NoteLabel | null>(null);
  const [total, setTotal] = useState(0);
  const [torch, setTorch] = useState(false);

  const speaker = useMemo(() => new Speaker(lang), []); // eslint-disable-line react-hooks/exhaustive-deps
  const stabilizer = useRef(new Stabilizer()).current;
  const shakeArmedUntil = useRef(0);
  const darkStreak = useRef(0);

  useEffect(() => {
    speaker.lang = lang;
  }, [lang, speaker]);

  useEffect(() => {
    void speaker.init().then(() => speaker.speak(say.ready(speaker.lang)));
    return () => speaker.dispose();
  }, [speaker]);

  useEffect(() => {
    if (!hasPermission) void requestPermission();
  }, [hasPermission, requestPermission]);

  // ---------- model ----------
  const tflite = useTensorflowModel(require('../../assets/model/naira.tflite'), []);
  const boxed = useMemo(
    () => (tflite.state === 'loaded' ? NitroModules.box(tflite.model) : undefined),
    [tflite],
  );
  const { resize } = useResizePlugin();

  // ---------- results from the camera thread ----------
  const onPrediction = useCallback(
    (label: Label, confidence: number, brightness: number) => {
      // Torch control for dim rooms, markets at night, etc.
      darkStreak.current = brightness < DARK_LEVEL ? darkStreak.current + 1 : 0;
      if (!torch && darkStreak.current >= DARK_FRAMES) setTorch(true);

      const ev = stabilizer.push(label, confidence);
      if (!ev) return;
      if (ev.type === 'cleared') {
        setCurrent(null);
        return;
      }
      if (isNote(ev.label)) {
        setCurrent(ev.label);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        speaker.speak(say.note(speaker.lang, ev.label));
      }
    },
    [speaker, stabilizer, torch],
  );
  const onPredictionJS = useMemo(() => Worklets.createRunOnJS(onPrediction), [onPrediction]);

  const frameProcessor = useFrameProcessor(
    (frame) => {
      'worklet';
      if (boxed == null) return;
      runAtTargetFps(5, () => {
        'worklet';
        const model = boxed.unbox();
        // Centre square crop: the user is told to hold the note in the middle.
        const side = Math.min(frame.width, frame.height);
        const input = resize(frame, {
          crop: { x: (frame.width - side) / 2, y: (frame.height - side) / 2, width: side, height: side },
          scale: { width: MODEL_INPUT_SIZE, height: MODEL_INPUT_SIZE },
          pixelFormat: 'rgb',
          dataType: 'uint8',
        });
        // Rough brightness from every 97th byte (cheap).
        let sum = 0;
        let n = 0;
        for (let i = 0; i < input.length; i += 97) {
          sum += input[i]!;
          n++;
        }
        const buf = input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength) as ArrayBuffer;
        const out = model.runSync([buf]);
        const { label, confidence } = topClass(new Float32Array(out[0]!));
        onPredictionJS(label, confidence, sum / n);
      });
    },
    [boxed, resize, onPredictionJS],
  );

  // ---------- gestures ----------
  const addCurrent = useCallback(() => {
    if (!current) {
      speaker.speak(say.total(speaker.lang, total));
      return;
    }
    const next = total + NOTE_VALUE[current];
    setTotal(next);
    setCurrent(null); // can't add the same sighting twice
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    speaker.speak(say.added(speaker.lang, next));
  }, [current, total, speaker]);

  const sayTotal = useCallback(() => {
    void Haptics.selectionAsync();
    speaker.speak(say.total(speaker.lang, total));
  }, [total, speaker]);

  const clearTotal = useCallback(() => {
    setTotal(0);
    setCurrent(null);
    stabilizer.reset();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    speaker.speak(say.cleared(speaker.lang));
  }, [speaker, stabilizer]);

  // Two shakes within 3 s clears the total: one accidental shake shouldn't wipe a count.
  useShake(() => {
    const now = Date.now();
    if (now < shakeArmedUntil.current) {
      shakeArmedUntil.current = 0;
      clearTotal();
    } else {
      shakeArmedUntil.current = now + 3000;
      speaker.speak(say.shakeAgain(speaker.lang));
    }
  });

  const nextLanguage = useCallback(() => {
    const i = (langIdx + 1) % LANGS.length;
    setLangIdx(i);
    speaker.lang = LANGS[i]!.code;
    speaker.speak({ clips: ['lang_name'], fallbackText: LANGS[i]!.name });
  }, [langIdx, speaker]);

  // TalkBack: double-tap = add, double-tap-and-hold = total, swipe up/down menu = clear.
  const onA11yAction = (e: AccessibilityActionEvent) => {
    switch (e.nativeEvent.actionName) {
      case 'activate':
        return addCurrent();
      case 'longpress':
        return sayTotal();
      case 'clear':
        return clearTotal();
      case 'language':
        return nextLanguage();
    }
  };

  // ---------- render ----------
  if (!hasPermission) {
    return (
      <Pressable style={styles.full} onPress={requestPermission} accessibilityRole="button"
        accessibilityLabel="Camera permission needed. Double tap to allow.">
        <Text style={styles.big}>Allow camera</Text>
      </Pressable>
    );
  }
  if (device == null) {
    return <View style={styles.full}><Text style={styles.big}>No back camera found</Text></View>;
  }

  return (
    <View style={styles.full}>
      <Camera
        style={StyleSheet.absoluteFill}
        device={device}
        format={format}
        isActive
        torch={torch ? 'on' : 'off'}
        frameProcessor={frameProcessor}
        pixelFormat="yuv"
      />
      <Pressable
        style={styles.touch}
        onPress={addCurrent}
        onLongPress={sayTotal}
        delayLongPress={600}
        accessible
        accessibilityRole="button"
        accessibilityLabel={
          current
            ? `${NOTE_VALUE[current]} naira seen. Total ${total} naira.`
            : `Money reader. Total ${total} naira.`
        }
        accessibilityHint="Double tap to add the note you are holding. Double tap and hold to hear the total."
        accessibilityActions={[
          { name: 'activate', label: 'Add note' },
          { name: 'longpress', label: 'Say total' },
          { name: 'clear', label: 'Clear total' },
          { name: 'language', label: 'Change language' },
        ]}
        onAccessibilityAction={onA11yAction}
      >
        <View style={styles.guide} importantForAccessibility="no-hide-descendants" />
        <Text style={styles.big} importantForAccessibility="no">
          {current ? formatNaira(NOTE_VALUE[current]) : '…'}
        </Text>
        <Text style={styles.total} importantForAccessibility="no">Total: {formatNaira(total)}</Text>
        {tflite.state === 'error' && <Text style={styles.err}>Model failed to load</Text>}
      </Pressable>
      <Pressable style={styles.langBar} onPress={nextLanguage} accessibilityRole="button"
        accessibilityLabel={`Language: ${LANGS[langIdx]!.name}. Double tap to change.`}>
        <Text style={styles.langText}>{LANGS[langIdx]!.name}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  touch: { ...StyleSheet.absoluteFill, bottom: 110, alignItems: 'center', justifyContent: 'center' },
  guide: { width: '80%', aspectRatio: 1, borderWidth: 4, borderColor: '#FFD400', borderRadius: 16, position: 'absolute' },
  big: { color: '#FFD400', fontSize: 64, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 8 },
  total: { color: '#fff', fontSize: 32, fontWeight: '800', marginTop: 12, textShadowColor: '#000', textShadowRadius: 8 },
  err: { color: '#ff6b6b', fontSize: 20, marginTop: 8 },
  langBar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 110, backgroundColor: '#FFD400', alignItems: 'center', justifyContent: 'center' },
  langText: { color: '#000', fontSize: 34, fontWeight: '900' },
});
