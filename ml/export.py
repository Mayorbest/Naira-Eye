"""Convert the trained model to a small int8 TFLite file and copy it into the app.

Input:  uint8 [1,224,224,3] RGB  (straight from the camera resize plugin)
Output: float32 [1,9] probabilities in LABELS order

Usage: python export.py [--model out/best.keras] [--no-copy]
"""
import argparse
import csv
import json
import shutil

import numpy as np
import tensorflow as tf

from common import APP_MODEL_DIR, IMG, LABELS, OUT, RAW, SPLITS
from train import center, decode


def representative_data(n=200):
    with SPLITS.open(newline="", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if r["split"] == "train"]
    rng = np.random.default_rng(0)
    for r in rng.permutation(rows)[:n]:
        img, _ = center(*decode(str(RAW / r["file"]), 0))
        yield [tf.cast(img[None], tf.float32)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default=str(OUT / "best.keras"))
    ap.add_argument("--no-copy", action="store_true")
    args = ap.parse_args()

    model = tf.keras.models.load_model(args.model)
    conv = tf.lite.TFLiteConverter.from_keras_model(model)
    conv.optimizations = [tf.lite.Optimize.DEFAULT]
    conv.representative_dataset = representative_data
    conv.target_spec.supported_ops = [tf.lite.OpsSet.TFLITE_BUILTINS_INT8]
    conv.inference_input_type = tf.uint8   # camera bytes go straight in
    conv.inference_output_type = tf.float32  # probabilities come straight out
    tfl = conv.convert()

    out = OUT / "naira.tflite"
    out.write_bytes(tfl)
    (OUT / "labels.json").write_text(json.dumps(LABELS))

    it = tf.lite.Interpreter(model_content=tfl)
    i, o = it.get_input_details()[0], it.get_output_details()[0]
    assert list(i["shape"]) == [1, IMG, IMG, 3] and i["dtype"] == np.uint8, i
    assert list(o["shape"]) == [1, len(LABELS)] and o["dtype"] == np.float32, o
    print(f"{out}: {len(tfl)/1024:.0f} KB, input {i['dtype'].__name__}{i['shape'].tolist()}, "
          f"output {o['dtype'].__name__}{o['shape'].tolist()}")

    if not args.no_copy:
        APP_MODEL_DIR.mkdir(parents=True, exist_ok=True)
        shutil.copy(out, APP_MODEL_DIR / "naira.tflite")
        shutil.copy(OUT / "labels.json", APP_MODEL_DIR / "labels.json")
        print(f"Copied into {APP_MODEL_DIR}. Run `npm run check-labels` in app/.")


if __name__ == "__main__":
    main()
