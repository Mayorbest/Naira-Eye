"""Evaluate the exported TFLite model (the exact file the phone runs) on the test split.

Writes out/eval.md with: overall accuracy, per-class accuracy, accuracy per
condition (worn, folded, low light, photos taken by blind users...), the
confusion matrix, and the dangerous mistakes (one note value read as another).
Put this table in your submission. It is the evidence for data quality and
reproducibility.

Usage: python evaluate.py [--split test] [--threshold 0.75]
"""
import argparse
import csv
from collections import defaultdict

import numpy as np
import tensorflow as tf

from common import CONDITIONS, LABELS, METADATA, OUT, RAW, SPLITS
from train import center, decode


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--split", default="test")
    ap.add_argument("--model", default=str(OUT / "naira.tflite"))
    ap.add_argument("--threshold", type=float, default=0.75, help="same as app minConfidence")
    args = ap.parse_args()

    meta = {}
    with METADATA.open(newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            meta[r["file"]] = r
    with SPLITS.open(newline="", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if r["split"] == args.split]
    if not rows:
        raise SystemExit(f"No rows in split '{args.split}'")

    it = tf.lite.Interpreter(model_path=args.model)
    it.allocate_tensors()
    inp, out = it.get_input_details()[0]["index"], it.get_output_details()[0]["index"]

    n = len(LABELS)
    cm = np.zeros((n, n), int)
    by_cond = defaultdict(lambda: [0, 0])
    unsure = wrong_money = 0
    for r in rows:
        img, _ = center(*decode(str(RAW / r["file"]), 0))
        it.set_tensor(inp, np.asarray(img, np.uint8)[None])
        it.invoke()
        p = it.get_tensor(out)[0]
        y, yhat = LABELS.index(r["label"]), int(p.argmax())
        cm[y, yhat] += 1
        ok = y == yhat
        if p[yhat] < args.threshold:
            unsure += 1  # app stays quiet instead of guessing
        elif not ok and LABELS[y] != "no_note" and LABELS[yhat] != "no_note":
            wrong_money += 1  # confidently said the wrong amount: the worst failure
        tags = list(filter(None, meta.get(r["file"], {}).get("conditions", "").split(";"))) or ["clean"]
        for t in tags + ["ALL"]:
            by_cond[t][0] += ok
            by_cond[t][1] += 1

    acc = np.trace(cm) / cm.sum()
    lines = [f"# NairaEye model evaluation ({args.split} split, {len(rows)} photos)\n",
             f"- **Accuracy:** {acc:.1%}",
             f"- **Confidently wrong amount** (said a different note, above {args.threshold:.0%} confidence): "
             f"{wrong_money} ({wrong_money/len(rows):.1%})",
             f"- **Stayed quiet** (below threshold, app asks user to adjust): {unsure} ({unsure/len(rows):.1%})\n",
             "## Accuracy by condition\n", "| Condition | Photos | Accuracy |", "|---|---|---|"]
    for t in ["ALL", "clean"] + CONDITIONS:
        if t in by_cond:
            c, tot = by_cond[t]
            lines.append(f"| {t} | {tot} | {c/tot:.1%} |")
    lines += ["\n## Per class\n", "| Class | Photos | Accuracy |", "|---|---|---|"]
    for i, l in enumerate(LABELS):
        tot = cm[i].sum()
        if tot:
            lines.append(f"| {l} | {tot} | {cm[i, i]/tot:.1%} |")
    lines += ["\n## Confusion matrix (rows = true, columns = predicted)\n",
              "| | " + " | ".join(LABELS) + " |", "|---" * (n + 1) + "|"]
    for i, l in enumerate(LABELS):
        lines.append(f"| **{l}** | " + " | ".join(str(v) for v in cm[i]) + " |")

    report = "\n".join(lines) + "\n"
    (OUT / "eval.md").write_text(report, encoding="utf-8")
    print(report)


if __name__ == "__main__":
    main()
