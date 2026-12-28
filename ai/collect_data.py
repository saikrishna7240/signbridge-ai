import csv
import cv2
import numpy as np
from pathlib import Path
import mediapipe as mp

from mediapipe.tasks import python
from mediapipe.tasks.python import vision


# =========================
# PATHS
# =========================

BASE_DIR = Path(__file__).resolve().parents[1]

MODEL_PATH = (
    BASE_DIR
    / "backend"
    / "models"
    / "hand_landmarker.task"
)

DATA_DIR = BASE_DIR / "dataset"
CSV_PATH = DATA_DIR / "landmarks.csv"

DATA_DIR.mkdir(
    parents=True,
    exist_ok=True
)


# =========================
# SETTINGS
# =========================

SAMPLES_PER_SIGN = 150

# Existing + new signs
SIGNS = [
    "hello",
    "thank_you",
    "yes",
    "no",
    "help",
    "please",
    "sorry",
    "bye",
    "good_morning",
    "good_night",
    "I am saikrishna",
    "you",
]


# =========================
# LANDMARK PROCESSING
# =========================

def normalize_landmarks(hand_landmarks):
    """
    Convert 21 hand landmarks
    into 63 normalized features.
    """

    points = np.array(
        [
            [lm.x, lm.y, lm.z]
            for lm in hand_landmarks
        ],
        dtype=np.float32
    )

    # Make wrist the origin
    points = points - points[0]

    # Scale normalization
    scale = np.max(
        np.linalg.norm(
            points[:, :2],
            axis=1
        )
    )

    if scale > 1e-6:
        points = points / scale

    return points.flatten().tolist()


# =========================
# CSV SETUP
# =========================

def create_csv():

    if CSV_PATH.exists():
        return

    header = ["label"]

    for i in range(63):
        header.append(f"f{i}")

    with open(
        CSV_PATH,
        "w",
        newline="",
        encoding="utf-8"
    ) as file:

        writer = csv.writer(file)
        writer.writerow(header)


# =========================
# COUNT EXISTING SAMPLES
# =========================

def get_sample_counts():

    counts = {
        sign: 0
        for sign in SIGNS
    }

    if not CSV_PATH.exists():
        return counts

    with open(
        CSV_PATH,
        "r",
        newline="",
        encoding="utf-8"
    ) as file:

        reader = csv.DictReader(file)

        for row in reader:

            label = row.get("label")

            if label in counts:
                counts[label] += 1

    return counts


# =========================
# COLLECT DATA
# =========================

def collect_sign(sign, detector):

    counts = get_sample_counts()

    existing = counts.get(sign, 0)

    if existing >= SAMPLES_PER_SIGN:

        print()
        print(
            f"{sign}: already has "
            f"{existing} samples."
        )

        print(
            "Skipping this sign."
        )

        return True

    remaining = (
        SAMPLES_PER_SIGN - existing
    )

    print()
    print("=" * 50)
    print(f"Collecting sign: {sign}")
    print("=" * 50)
    print(
        f"Existing samples: {existing}"
    )
    print(
        f"Samples to collect: {remaining}"
    )
    print()
    print("Press SPACE to start collecting.")
    print("Press Q to quit.")

    cap = cv2.VideoCapture(0)

    if not cap.isOpened():

        print(
            "ERROR: Could not open webcam."
        )

        return False

    started = False
    collected = 0

    while True:

        ret, frame = cap.read()

        if not ret:

            print(
                "ERROR: Could not read webcam frame."
            )

            break

        # Mirror camera
        frame = cv2.flip(
            frame,
            1
        )

        display = frame.copy()

        # BGR → RGB
        rgb = cv2.cvtColor(
            frame,
            cv2.COLOR_BGR2RGB
        )

        mp_image = mp.Image(
            image_format=mp.ImageFormat.SRGB,
            data=rgb
        )

        # Detect hand
        result = detector.detect(
            mp_image
        )

        if result.hand_landmarks:

            hand = result.hand_landmarks[0]

            landmarks = normalize_landmarks(
                hand
            )

            if (
                started
                and collected < remaining
            ):

                with open(
                    CSV_PATH,
                    "a",
                    newline="",
                    encoding="utf-8"
                ) as file:

                    writer = csv.writer(file)

                    writer.writerow(
                        [sign] + landmarks
                    )

                collected += 1

        # =========================
        # UI
        # =========================

        cv2.putText(
            display,
            f"Sign: {sign}",
            (20, 40),
            cv2.FONT_HERSHEY_SIMPLEX,
            1,
            (0, 255, 0),
            2
        )

        cv2.putText(
            display,
            (
                f"Samples: "
                f"{existing + collected}/"
                f"{SAMPLES_PER_SIGN}"
            ),
            (20, 80),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.8,
            (255, 255, 0),
            2
        )

        if not started:

            cv2.putText(
                display,
                "Press SPACE to start",
                (20, 125),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.8,
                (0, 255, 255),
                2
            )

        else:

            cv2.putText(
                display,
                "Show your hand clearly",
                (20, 125),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.7,
                (0, 255, 0),
                2
            )

        cv2.putText(
            display,
            "Q = Quit",
            (20, 165),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7,
            (0, 0, 255),
            2
        )

        cv2.imshow(
            "SignBridge - Data Collection",
            display
        )

        key = cv2.waitKey(1) & 0xFF

        # Start
        if key == ord(" "):

            started = True

            print(
                f"Collecting {sign}..."
            )

        # Quit
        if key == ord("q"):

            cap.release()
            cv2.destroyAllWindows()

            return False

        # Completed
        if collected >= remaining:

            print()
            print(
                f"Completed {sign}: "
                f"{existing + collected} samples"
            )

            break

    cap.release()
    cv2.destroyAllWindows()

    return True


# =========================
# MAIN
# =========================

def main():

    print()
    print("=" * 50)
    print("       SignBridge Data Collection")
    print("=" * 50)
    print()

    if not MODEL_PATH.exists():

        print("ERROR:")
        print(
            "Hand Landmarker model not found."
        )

        print()
        print("Expected location:")
        print(MODEL_PATH)

        return

    create_csv()

    # =========================
    # SHOW CURRENT DATASET
    # =========================

    counts = get_sample_counts()

    print("Current dataset:")
    print()

    for index, sign in enumerate(
        SIGNS,
        start=1
    ):

        print(
            f"{index}. "
            f"{sign:<15} "
            f"{counts[sign]}/{SAMPLES_PER_SIGN}"
        )

    print()

    # =========================
    # SELECT SIGN
    # =========================

    print(
        "Enter the number of the sign "
        "you want to collect."
    )

    print(
        "Enter 0 to exit."
    )

    try:

        choice = int(
            input("Your choice: ")
        )

    except ValueError:

        print(
            "Invalid choice."
        )

        return

    if choice == 0:

        print(
            "Data collection cancelled."
        )

        return

    if (
        choice < 1
        or choice > len(SIGNS)
    ):

        print(
            "Invalid sign number."
        )

        return

    selected_sign = SIGNS[
        choice - 1
    ]

    # =========================
    # MEDIAPIPE
    # =========================

    options = (
        vision.HandLandmarkerOptions(
            base_options=python.BaseOptions(
                model_asset_path=str(
                    MODEL_PATH
                )
            ),
            running_mode=(
                vision.RunningMode.IMAGE
            ),
            num_hands=1,
            min_hand_detection_confidence=0.5,
            min_hand_presence_confidence=0.5,
            min_tracking_confidence=0.5,
        )
    )

    with vision.HandLandmarker.create_from_options(
        options
    ) as detector:

        collect_sign(
            selected_sign,
            detector
        )

    print()
    print("=" * 50)
    print("Data collection finished.")
    print(
        f"Dataset: {CSV_PATH}"
    )
    print("=" * 50)


if __name__ == "__main__":
    main()
