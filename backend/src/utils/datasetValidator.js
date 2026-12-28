const MIN_CLASSES_FOR_TRAINING = 2;
const MIN_SAMPLES_PER_CLASS = 10;
const EXPECTED_FEATURE_COUNT = 63;

/**
 * Validate dataset counts and readiness for stratified Random Forest training.
 * Checks minimum class count, minimum samples per class (required for 80/20 stratified split),
 * feature count integrity, and severe class imbalance warnings.
 */
function validateDatasetReadiness(gestureStats) {
  const errors = [];
  const warnings = [];

  const enabledGestures = gestureStats.filter((g) => g.isEnabled);
  const trainableGestures = enabledGestures.filter((g) => g.validSamples > 0);
  const totalValidSamples = trainableGestures.reduce(
    (sum, g) => sum + g.validSamples,
    0
  );

  if (trainableGestures.length < MIN_CLASSES_FOR_TRAINING) {
    errors.push(
      `At least ${MIN_CLASSES_FOR_TRAINING} enabled gestures with valid samples are required for training (found ${trainableGestures.length}).`
    );
  }

  const insufficientClasses = enabledGestures.filter(
    (g) => g.validSamples > 0 && g.validSamples < MIN_SAMPLES_PER_CLASS
  );
  if (insufficientClasses.length > 0) {
    const details = insufficientClasses
      .map((g) => `${g.label} (${g.validSamples}/${MIN_SAMPLES_PER_CLASS})`)
      .join(", ");
    errors.push(
      `Each included gesture needs at least ${MIN_SAMPLES_PER_CLASS} valid samples for stratified train/test splitting: ${details}.`
    );
  }

  const emptyEnabled = enabledGestures.filter((g) => g.validSamples === 0);
  if (emptyEnabled.length > 0) {
    warnings.push(
      `${emptyEnabled.length} enabled gesture(s) have 0 valid samples and will be excluded until samples are collected: ${emptyEnabled
        .map((g) => g.label)
        .join(", ")}.`
    );
  }

  if (trainableGestures.length >= 2) {
    const counts = trainableGestures.map((g) => g.validSamples);
    const minCount = Math.min(...counts);
    const maxCount = Math.max(...counts);
    const ratio = minCount > 0 ? maxCount / minCount : Infinity;
    if (ratio >= 3) {
      warnings.push(
        `Class imbalance detected (max/min ratio ${ratio.toFixed(1)}x: ${maxCount} vs ${minCount}). Consider collecting more samples for underrepresented gestures.`
      );
    }
  }

  const invalidSamplesTotal = gestureStats.reduce(
    (sum, g) => sum + g.invalidSamples,
    0
  );
  if (invalidSamplesTotal > 0) {
    warnings.push(
      `${invalidSamplesTotal} invalid sample(s) exist and will be excluded from training.`
    );
  }

  return {
    isValid: errors.length === 0,
    totalValidSamples,
    trainableClassCount: trainableGestures.length,
    minSamplesPerClass: MIN_SAMPLES_PER_CLASS,
    expectedFeatureCount: EXPECTED_FEATURE_COUNT,
    errors,
    warnings,
  };
}

function validateFeatureVector(features) {
  if (!Array.isArray(features) || features.length !== EXPECTED_FEATURE_COUNT) {
    return false;
  }
  return features.every((val) => typeof val === "number" && Number.isFinite(val));
}

module.exports = {
  MIN_CLASSES_FOR_TRAINING,
  MIN_SAMPLES_PER_CLASS,
  EXPECTED_FEATURE_COUNT,
  validateDatasetReadiness,
  validateFeatureVector,
};
