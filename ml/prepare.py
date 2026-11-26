"""Check the dataset and make a leak-free train/val/test split.

Usage:
    python prepare.py            # validate + split
    python prepare.py --init     # add rows for new photos to metadata.csv

Why split by note_id and not by photo: we take many photos of the same
physical note. If photo 1 of note A is in train and photo 2 of note A is in
test, the test score is inflated (the model has "seen" that note). Judges who
know ML will ask about this, so every physical note goes to exactly one split.
"""
import argparse
import csv
import random
import sys
from collections import Counter, defaultdict

from common import CONDITIONS, LABELS, METADATA, RAW, SEED, SPLITS

FIELDS = ["file", "label", "note_id", "conditions", "light", "captured_by", "device"]
IMG_EXT = {".jpg", ".jpeg", ".png", ".webp"}


def scan_photos():
    photos = []
    for label in LABELS:
        d = RAW / label
        if d.is_dir():
            photos += [f"{label}/{p.name}" for p in sorted(d.iterdir()) if p.suffix.lower() in IMG_EXT]
    return photos


def read_meta():
    if not METADATA.exists():
        return []
    with METADATA.open(newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def init():
    rows = read_meta()
    known = {r["file"] for r in rows}
    added = 0
    for f in scan_photos():
        if f not in known:
            # note_id defaults to the file stem; EDIT IT so all photos of one physical
            # note share an id (e.g. "n1000_007"). Easiest: name files n1000_007_a.jpg,
            # n1000_007_b.jpg... and this picks up the "n1000_007" part automatically.
            stem = f.split("/")[1].rsplit(".", 1)[0]
            parts = stem.split("_")
            note_id = "_".join(parts[:-1]) if len(parts) >= 3 else stem
            rows.append({"file": f, "label": f.split("/")[0], "note_id": note_id,
                         "conditions": "", "light": "", "captured_by": "", "device": ""})
            added += 1
    METADATA.parent.mkdir(parents=True, exist_ok=True)
    with METADATA.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=FIELDS)
        w.writeheader()
        w.writerows(rows)
    print(f"metadata.csv: {len(rows)} rows ({added} new). Fill in conditions/light/captured_by.")


def split(rows, val=0.15, test=0.15):
    # Group notes per label so each split gets every denomination.
    notes_by_label = defaultdict(set)
    for r in rows:
        notes_by_label[r["label"]].add(r["note_id"])
    rng = random.Random(SEED)
    assign = {}
    for label, notes in notes_by_label.items():
        notes = sorted(notes)
        rng.shuffle(notes)
        n = len(notes)
        n_test = max(1, round(n * test)) if n >= 3 else 0
        n_val = max(1, round(n * val)) if n >= 3 else 0
        for i, nid in enumerate(notes):
            assign[nid] = "test" if i < n_test else "val" if i < n_test + n_val else "train"
    return assign


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--init", action="store_true")
    args = ap.parse_args()
    if args.init:
        return init()

    rows = read_meta()
    if not rows:
        sys.exit("No metadata.csv. Put photos in data/raw/<label>/ and run: python prepare.py --init")

    problems = []
    on_disk = set(scan_photos())
    for r in rows:
        if r["label"] not in LABELS:
            problems.append(f"{r['file']}: unknown label {r['label']}")
        if r["file"] not in on_disk:
            problems.append(f"{r['file']}: listed but file missing")
        for c in filter(None, r["conditions"].split(";")):
            if c not in CONDITIONS:
                problems.append(f"{r['file']}: unknown condition '{c}'")
    missing = on_disk - {r["file"] for r in rows}
    if missing:
        problems.append(f"{len(missing)} photos not in metadata.csv (run --init)")
    if problems:
        print("\n".join(problems[:30]))
        sys.exit(f"{len(problems)} problem(s). Fix them first.")

    assign = split(rows)
    with SPLITS.open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["file", "label", "split"])
        for r in rows:
            w.writerow([r["file"], r["label"], assign[r["note_id"]]])

    counts = Counter((assign[r["note_id"]], r["label"]) for r in rows)
    notes = Counter(r["label"] for r in {r["note_id"]: r for r in rows}.values())
    print(f"{'label':9} {'notes':>6} {'train':>6} {'val':>5} {'test':>5}")
    for l in LABELS:
        print(f"{l:9} {notes[l]:>6} {counts[('train', l)]:>6} {counts[('val', l)]:>5} {counts[('test', l)]:>5}")
    thin = [l for l in LABELS if notes[l] < 10]
    if thin:
        print(f"\nWARNING: fewer than 10 physical notes for {thin}. Aim for 30+ per class.")
    print(f"\nWrote {SPLITS}")


if __name__ == "__main__":
    main()
