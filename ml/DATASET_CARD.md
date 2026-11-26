# NairaEye Naira Notes Dataset — dataset card (fill in before publishing)

## What it is
Photos of Nigerian naira banknotes (₦5 to ₦1000, old and 2022 redesigned ₦200/₦500/₦1000) plus "no note" photos, taken in real conditions on low-cost Android phones, including photos taken by blind and low-vision people. It was made to train an offline note reader for blind users.

## Numbers
| Class | Physical notes | Photos | Taken by blind users |
|---|---|---|---|
| n5 … n1000, no_note | | | |

## How it was collected
- Dates, places (market, home, bus park…), phones used:
- Who took the photos (sighted team / blind testers) and how consent was obtained:
- Conditions covered: worn, folded, crumpled, low light, glare, partial view, both sides, any rotation.

## Files
- `raw/<label>/<label>_<note>_<shot>.jpg`
- `metadata.csv`: file, label, note_id, conditions, light, captured_by, device
- `splits.csv`: train/val/test, split by physical note (no note appears in two splits), seed 42

## Reproduce the model
```
pip install -r requirements.txt
python prepare.py && python train.py && python export.py && python evaluate.py
```
Expected test results: see `eval.md` (commit it with the release).

## Privacy and limits
- No faces, hands only where needed. Photo EXIF/GPS data stripped before release.
- Serial numbers are visible on banknotes. State whether you blurred them.
- Known gaps (e.g. few ₦5 notes in circulation, no fake notes):

## Licence
Suggest CC BY 4.0 for the photos and MIT for the code.
