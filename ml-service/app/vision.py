import threading
import cv2
import numpy as np
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision

from .config import HAND_LANDMARKER_PATH

EXPECTED_FEATURE_COUNT = 63

_detector = None
_detector_lock = threading.Lock()


def _get_detector():
    global _detector
    if _detector is None:
        if not HAND_LANDMARKER_PATH.exists():
            raise FileNotFoundError(
                f"Hand landmarker task not found: {HAND_LANDMARKER_PATH}"
            )
        options = vision.HandLandmarkerOptions(
            base_options=python.BaseOptions(
                model_asset_path=str(HAND_LANDMARKER_PATH)
            ),
            running_mode=vision.RunningMode.IMAGE,
            num_hands=1,
            min_hand_detection_confidence=0.5,
            min_hand_presence_confidence=0.5,
            min_tracking_confidence=0.5,
        )
        _detector = vision.HandLandmarker.create_from_options(options)
    return _detector


def normalize_hand_landmarks(hand_landmarks) -> dict:
    """
    Convert 21 MediaPipe hand landmarks into the canonical 63-feature vector:
    - Order: [x0, y0, z0, x1, y1, z1, ..., x20, y20, z20]
    - Translation: subtract wrist landmark (index 0)
    - Scale: divide all X, Y, Z by max 2D XY Euclidean norm from wrist
    """
    points = np.array(
        [[lm.x, lm.y, lm.z] for lm in hand_landmarks],
        dtype=np.float32,
    )

    if points.shape != (21, 3):
        raise ValueError(f"Expected 21x3 landmarks, got {points.shape}")

    points = points - points[0]

    scale = float(np.max(np.linalg.norm(points[:, :2], axis=1)))
    if scale > 1e-6:
        points = points / scale

    features = points.flatten().tolist()
    if len(features) != EXPECTED_FEATURE_COUNT or not np.isfinite(features).all():
        raise ValueError("Extracted features failed numerical validation")

    return {
        "features": features,
        "scale_norm": round(scale, 6),
        "landmark_count": 21,
    }


def extract_landmarks_from_bytes(image_bytes: bytes) -> dict | None:
    array = np.frombuffer(image_bytes, dtype=np.uint8)
    frame = cv2.imdecode(array, cv2.IMREAD_COLOR)
    if frame is None:
        return None

    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
    mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)

    with _detector_lock:
        detector = _get_detector()
        result = detector.detect(mp_image)

    if not result.hand_landmarks:
        return None

    return normalize_hand_landmarks(result.hand_landmarks[0])
