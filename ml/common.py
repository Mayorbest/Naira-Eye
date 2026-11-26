"""Shared settings for the NairaEye note model.

LABELS order is the contract with the app (app/src/config/denominations.ts).
Change it in both places or `npm run check-labels` will fail.
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
RAW = DATA / "raw"                 # data/raw/<label>/<photo>.jpg
METADATA = DATA / "metadata.csv"   # one row per photo, see DATASET_CARD.md
SPLITS = DATA / "splits.csv"
OUT = ROOT / "out"
APP_MODEL_DIR = ROOT.parent / "app" / "assets" / "model"

LABELS = ["n5", "n10", "n20", "n50", "n100", "n200", "n500", "n1000", "no_note"]
IMG = 224
SEED = 42

# Condition tags used in metadata.csv (semicolon separated). Evaluation reports
# accuracy per tag, which is the evidence for the "data quality" score.
CONDITIONS = ["worn", "folded", "crumpled", "low_light", "glare", "partial",
              "blind_captured", "old_design", "new_design"]
