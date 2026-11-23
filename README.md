# NairaEye

An offline Android app that helps blind people handle money. It reads naira notes out loud and keeps a running total. Later it will also read POS screens and receipts and check bank SMS alerts.

Everything runs on the phone. The release build has no internet permission at all.

```
naira-eye/
├── app/   TypeScript · React Native (Expo dev build) · VisionCamera · TFLite
└── ml/    Python · TensorFlow · trains the note model and exports naira.tflite
```

> **The model in `app/assets/model/` right now is a placeholder** trained on fake images, so the app can build. It does not recognise real money. Replace it by following "Train the real model" below.

---

## How the note reader works

1. The camera sends frames to a worklet on the camera thread, 5 times per second.
2. Each frame is cropped to the centre square and resized to 224×224 RGB bytes, then passed straight into the int8 MobileNetV3 model (about 600 KB). The model gives a probability for each class: `n5 … n1000, no_note`.
3. The **stabilizer** (`src/ml/stabilizer.ts`) only speaks when 5 of the last 7 frames agree with at least 75% confidence. It won't announce the same note again until the camera has seen "no note" for a moment. This stops flickering and double counting.
4. The **speaker** plays native-speaker clips joined together ("three" + "thousand" + "five" + "hundred" + "naira"). If any clip is missing, it falls back to the phone's offline text-to-speech.
5. If the picture is too dark, the torch turns on by itself.

### Gestures (designed to be tested with blind users)

| Action | Without TalkBack | With TalkBack |
|---|---|---|
| Add the note being held | Tap anywhere | Double tap |
| Hear the total | Long press | Double tap and hold |
| Clear the total | Shake twice within 3 s | Shake twice, or the "Clear total" action |
| Change language | Bottom yellow bar | Bottom bar, or the "Change language" action |

Every action also gives a vibration you can feel.

---

## Setup

### App (TypeScript)

You need Node 20+, JDK 17 and Android Studio with an SDK. Expo Go **won't** work because the camera and TFLite need native code, so we use a dev build.

```bash
cd app
npm install
npm run typecheck && npm test      # 4 logic tests should pass
npx expo run:android               # builds and installs on a USB-connected phone
npm start                          # later runs: just start Metro
```

Offline release APK for testers and judges (the INTERNET permission is removed):

```bash
OFFLINE_RELEASE=1 npx expo prebuild --clean
cd android && ./gradlew assembleRelease
```

On Windows PowerShell, set the variable first: `$env:OFFLINE_RELEASE="1"`.

### Model (Python)

```bash
cd ml
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Try the whole pipeline on fake data first (about 2 minutes):

```bash
python make_synthetic.py && python prepare.py --init && python prepare.py
python train.py --epochs 2 --finetune-epochs 1 --no-pretrained
python export.py && python evaluate.py
```

Then delete `ml/data/` before collecting real photos.

---

## Train the real model

1. **Photograph notes.** Save them in `ml/data/raw/<label>/` with the name `<label>_<noteNumber>_<shot>.jpg`, for example `n1000_007_c.jpg` is the third photo of physical ₦1000 note number 7. `no_note` holds photos of hands, wallets, tables, receipts and other things that aren't money.
2. `python prepare.py --init` adds every photo to `data/metadata.csv`. Fill in the `conditions` column (`worn;folded;low_light;blind_captured;new_design` …).
3. `python prepare.py` checks everything and splits by **physical note**, so no note appears in both train and test.
4. `python train.py`, then `python export.py` (this copies the model into the app), then `python evaluate.py`.
5. `cd ../app && npm run check-labels`, then rebuild.

`evaluate.py` writes `ml/out/eval.md` with accuracy per condition and per class, plus the number of times the model **confidently said the wrong amount**. That last number is the one that matters most for safety. Put the table in your submission.

**Targets:** at least 30 physical notes per class, with 8 to 15 photos of each in different conditions. Aim for 25%+ of the photos to be taken by blind testers. Old and new ₦200/₦500/₦1000 notes go in the same folder, tagged `old_design` or `new_design`.

See `ml/DATASET_CARD.md` for what to publish with the dataset.

---

## Voices

`VOICE_SCRIPT.md` lists every clip to record. Drop the files into `app/assets/voice/<lang>/` and run `npm run gen-clips`. English and Pidgin can say any total from about 30 number clips. Yoruba, Hausa and Igbo use whole-amount clips for now, because their counting systems need a native speaker to write the rules properly. Ask your testers to check the wording.

---

## Five-week plan (10 Dec 2026 – 15 Jan 2027)

| Week | Focus |
|---|---|
| Before 10 Dec | Confirm with the organisers what prep work is allowed before the build period. Book the school for the blind or disability group. Collect notes (borrow from friends and market traders). |
| 1 | Photo collection sprint, first real model, app running on a cheap phone. Record Pidgin and English voices. |
| 2 | First testing session (3–5 testers). Record it. Fix gestures and wording. Retrain with photos the testers took. |
| 3 | Second testing session. Native-language clips. Measure speed on the cheapest phone you can find. |
| 4 | Extras only if the note reader is solid: POS and receipt amounts (ML Kit text recognition), then the SMS checker. |
| 5 | Freeze features. Accessibility note, dataset publication, 5-minute demo video (including the sighted fraud attempt). |

## Roadmap after the note reader
- `src/features/pos` reads the large amount on a POS screen or slip with ML Kit offline text recognition (`@react-native-ml-kit/text-recognition`) and speaks it before you enter your PIN.
- `src/features/sms` reads bank SMS aloud and flags messages that don't look like real alerts (wrong sender ID, a link in the message, balance arithmetic that doesn't add up, urgent wording). This uses rules first, with a small Python-trained text classifier later.
