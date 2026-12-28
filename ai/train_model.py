import csv
import json
from pathlib import Path

import joblib
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, accuracy_score
from sklearn.model_selection import train_test_split


# ============================================================
# PROJECT PATHS
# ============================================================

# SignBridge/
# ├── ai/
# │   └── train_model.py
# ├── dataset/
# │   └── landmarks.csv
# └── backend/
#     └── data/
#         ├── sign_model.joblib
#         └── labels.json

ROOT = Path(__file__).resolve().parents[1]

DATASET = ROOT / "dataset"

MODEL_DIR = ROOT / "backend" / "data"
MODEL_DIR.mkdir(parents=True, exist_ok=True)


# ============================================================
# LOAD DATASET
# ============================================================

X = []
y = []

print("=" * 60)
print("SignBridge AI Model Training")
print("=" * 60)

print()
print("Project root:", ROOT)
print("Dataset folder:", DATASET)
print("Model folder:", MODEL_DIR)
print()


csv_files = sorted(DATASET.glob("*.csv"))

if not csv_files:
    raise SystemExit(
        f"No CSV dataset found in:\n{DATASET}\n"
        "Run collect_data.py first."
    )


print("Dataset files found:")

for csv_file in csv_files:
    print(" -", csv_file.name)

print()


# ============================================================
# READ CSV FILES
# ============================================================

for csv_file in csv_files:

    print("Loading:", csv_file.name)

    with csv_file.open(
        encoding="utf-8",
        newline=""
    ) as f:

        reader = csv.DictReader(f)

        for row in reader:

            label = row["label"]

            features = [
                float(row[f"f{i}"])
                for i in range(63)
            ]

            X.append(features)
            y.append(label)


# ============================================================
# CHECK DATA
# ============================================================

if not X:

    raise SystemExit(
        "Dataset is empty. Run collect_data.py first."
    )


labels = sorted(set(y))

print()
print("Classes found:")

for label in labels:
    print(
        f" - {label}: {y.count(label)} samples"
    )

print()

if len(labels) < 2:

    raise SystemExit(
        "Train at least two different sign classes."
    )


# ============================================================
# CONVERT DATA
# ============================================================

label_to_id = {
    label: i
    for i, label in enumerate(labels)
}

y_ids = np.array(
    [label_to_id[value] for value in y],
    dtype=np.int64
)

X = np.array(
    X,
    dtype=np.float32
)


print("Total samples:", len(X))
print("Features per sample:", X.shape[1])
print("Number of classes:", len(labels))


# ============================================================
# TRAIN / TEST SPLIT
# ============================================================

X_train, X_test, y_train, y_test = train_test_split(
    X,
    y_ids,
    test_size=0.20,
    random_state=42,
    stratify=y_ids,
)


print()
print("Training samples:", len(X_train))
print("Testing samples:", len(X_test))


# ============================================================
# RANDOM FOREST MODEL
# ============================================================

print()
print("Training Random Forest model...")

model = RandomForestClassifier(
    n_estimators=250,
    random_state=42,
    n_jobs=-1,
    class_weight="balanced",
)

model.fit(
    X_train,
    y_train
)


# ============================================================
# EVALUATION
# ============================================================

pred = model.predict(X_test)

accuracy = accuracy_score(
    y_test,
    pred
)

print()
print("=" * 60)
print("MODEL RESULTS")
print("=" * 60)

print()
print("Labels:", labels)

print(
    "Accuracy:",
    round(accuracy, 4)
)

print()

print(
    classification_report(
        y_test,
        pred,
        target_names=labels
    )
)


# ============================================================
# SAVE MODEL
# ============================================================

MODEL_PATH = MODEL_DIR / "sign_model.joblib"
LABEL_PATH = MODEL_DIR / "labels.json"

joblib.dump(
    model,
    MODEL_PATH
)

LABEL_PATH.write_text(
    json.dumps(
        labels,
        indent=2
    ),
    encoding="utf-8"
)


# ============================================================
# FINISHED
# ============================================================

print("=" * 60)
print("TRAINING COMPLETE")
print("=" * 60)

print()
print("Model saved to:")
print(MODEL_PATH)

print()
print("Labels saved to:")
print(LABEL_PATH)

print()
print("SignBridge AI model is ready.")