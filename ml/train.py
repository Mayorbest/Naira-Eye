"""Train the note classifier (MobileNetV3-Small, transfer learning).

Usage:
    python train.py                     # normal run, downloads ImageNet weights once
    python train.py --epochs 3 --no-pretrained   # quick smoke test, no download

Why a classifier and not YOLO: the user holds one note in the middle of the
frame, so we only need "which note is this", not "where are the notes".
A classifier is smaller, faster on cheap phones, and needs no box labelling,
so your data collection time goes into more photos instead.

Augmentation copies what really happens to a blind user's photo: any
rotation (they can't see which way up the note is), tilt, partial framing,
dim light, glare and blur.
"""
import argparse
import csv
import json

import numpy as np
import tensorflow as tf

from common import IMG, LABELS, OUT, RAW, SEED, SPLITS

AUTOTUNE = tf.data.AUTOTUNE


def load_split(name):
    with SPLITS.open(newline="", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if r["split"] == name]
    paths = [str(RAW / r["file"]) for r in rows]
    labels = [LABELS.index(r["label"]) for r in rows]
    return paths, labels


def decode(path, label):
    img = tf.io.decode_image(tf.io.read_file(path), channels=3, expand_animations=False)
    # Same centre-square crop the app uses, then resize a bit larger for random cropping.
    h, w = tf.shape(img)[0], tf.shape(img)[1]
    s = tf.minimum(h, w)
    img = tf.image.crop_to_bounding_box(img, (h - s) // 2, (w - s) // 2, s, s)
    img = tf.image.resize(img, (int(IMG * 1.15), int(IMG * 1.15)))
    return img, label


def augment(img, label):
    img = tf.image.rot90(img, tf.random.uniform([], 0, 4, dtype=tf.int32))  # any way up
    img = tf.image.random_flip_left_right(img)   # back side looks different but mirrored views happen
    img = tf.image.random_crop(img, (IMG, IMG, 3))  # partial framing
    img = tf.image.random_brightness(img, 60.0)   # dim rooms / sun
    img = tf.image.random_contrast(img, 0.6, 1.4)
    img = tf.image.random_saturation(img, 0.6, 1.4)
    img = tf.image.random_hue(img, 0.04)          # cheap camera colour casts
    if tf.random.uniform([]) < 0.3:               # motion / focus blur
        img = tf.nn.avg_pool2d(img[None], 3, 1, "SAME")[0]
    if tf.random.uniform([]) < 0.3:               # sensor noise in low light
        img = img + tf.random.normal(tf.shape(img), stddev=8.0)
    return tf.clip_by_value(img, 0, 255), label


def center(img, label):
    off = int(IMG * 0.075)
    return tf.image.crop_to_bounding_box(img, off, off, IMG, IMG), label


def dataset(name, batch, train):
    paths, labels = load_split(name)
    ds = tf.data.Dataset.from_tensor_slices((paths, labels))
    if train:
        ds = ds.shuffle(len(paths), seed=SEED, reshuffle_each_iteration=True)
    ds = ds.map(decode, num_parallel_calls=AUTOTUNE)
    ds = ds.map(augment if train else center, num_parallel_calls=AUTOTUNE)
    return ds.batch(batch).prefetch(AUTOTUNE), labels


def build(pretrained=True):
    # include_preprocessing=True: the model takes raw 0-255 pixels, exactly what the
    # phone's camera resize gives us, so there's no normalisation code to get wrong in the app.
    base = tf.keras.applications.MobileNetV3Small(
        input_shape=(IMG, IMG, 3), include_top=False, pooling="avg",
        weights="imagenet" if pretrained else None, include_preprocessing=True,
        minimalistic=True)  # minimalistic = no hard-swish/SE: faster, quantises cleanly
    base.trainable = False
    inp = tf.keras.Input((IMG, IMG, 3))
    x = base(inp, training=False)
    x = tf.keras.layers.Dropout(0.3)(x)
    out = tf.keras.layers.Dense(len(LABELS), activation="softmax")(x)
    return tf.keras.Model(inp, out), base


def class_weights(labels):
    counts = np.bincount(labels, minlength=len(LABELS)).astype(float)
    counts[counts == 0] = 1
    w = counts.sum() / (len(LABELS) * counts)
    return {i: float(v) for i, v in enumerate(w)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=15, help="head-only epochs")
    ap.add_argument("--finetune-epochs", type=int, default=15)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--no-pretrained", action="store_true")
    args = ap.parse_args()
    tf.keras.utils.set_random_seed(SEED)
    OUT.mkdir(exist_ok=True)

    train_ds, train_labels = dataset("train", args.batch, True)
    val_ds, _ = dataset("val", args.batch, False)
    model, base = build(not args.no_pretrained)
    cw = class_weights(train_labels)
    ckpt = tf.keras.callbacks.ModelCheckpoint(str(OUT / "best.keras"), monitor="val_accuracy",
                                              save_best_only=True)
    stop = tf.keras.callbacks.EarlyStopping(monitor="val_accuracy", patience=5, restore_best_weights=True)

    # Phase 1: train only the new head.
    model.compile(optimizer=tf.keras.optimizers.Adam(1e-3), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
    h1 = model.fit(train_ds, validation_data=val_ds, epochs=args.epochs, class_weight=cw,
                   callbacks=[ckpt, stop])

    # Phase 2: unfreeze the top of the backbone, small learning rate.
    if args.finetune_epochs > 0:
        base.trainable = True
        for layer in base.layers[: int(len(base.layers) * 0.6)]:
            layer.trainable = False
        for layer in base.layers:  # keep BatchNorm frozen for small datasets
            if isinstance(layer, tf.keras.layers.BatchNormalization):
                layer.trainable = False
        model.compile(optimizer=tf.keras.optimizers.Adam(1e-5), loss="sparse_categorical_crossentropy", metrics=["accuracy"])
        h2 = model.fit(train_ds, validation_data=val_ds, epochs=args.finetune_epochs, class_weight=cw,
                       callbacks=[ckpt, stop])
    else:
        h2 = None

    model.save(OUT / "final.keras")
    hist = {k: h1.history[k] + (h2.history[k] if h2 else []) for k in h1.history}
    (OUT / "history.json").write_text(json.dumps(hist, indent=1))
    print(f"Saved {OUT/'best.keras'}. Best val accuracy: {max(hist['val_accuracy']):.3f}")


if __name__ == "__main__":
    main()
