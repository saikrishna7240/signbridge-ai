const crypto = require("crypto");
const prisma = require("../config/prisma");
const mlClient = require("./mlClient");
const gestureService = require("./gestureService");
const AppError = require("../utils/AppError");
const {
  EXPECTED_FEATURE_COUNT,
  validateDatasetReadiness,
  validateFeatureVector,
} = require("../utils/datasetValidator");

async function getDatasetSummary() {
  const gestures = await gestureService.listGestures({ includeDisabled: true });
  const validation = validateDatasetReadiness(gestures);

  const totalSamples = gestures.reduce((sum, g) => sum + g.totalSamples, 0);
  const totalInvalidSamples = gestures.reduce(
    (sum, g) => sum + g.invalidSamples,
    0
  );

  return {
    totalGestures: gestures.length,
    enabledGestures: gestures.filter((g) => g.isEnabled).length,
    totalSamples,
    totalValidSamples: validation.totalValidSamples,
    totalInvalidSamples,
    gestures,
    validation,
  };
}

async function listSamples({ gestureId, isValid, page = 1, limit = 25 }) {
  const where = {};
  if (gestureId) where.gestureId = gestureId;
  if (typeof isValid === "boolean") where.isValid = isValid;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    prisma.datasetSample.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        gesture: {
          select: { id: true, label: true, displayName: true },
        },
        collectedBy: {
          select: { id: true, name: true, email: true },
        },
      },
    }),
    prisma.datasetSample.count({ where }),
  ]);

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

async function collectWebcamSample({
  gestureId,
  imageBuffer,
  filename,
  mimetype,
  adminId,
  notes,
}) {
  const gesture = await prisma.gesture.findUnique({ where: { id: gestureId } });
  if (!gesture) {
    throw new AppError(404, "Selected gesture not found", "GESTURE_NOT_FOUND");
  }
  if (!gesture.isEnabled) {
    throw new AppError(
      400,
      `Gesture '${gesture.label}' is disabled. Enable it before collecting samples.`,
      "GESTURE_DISABLED"
    );
  }

  const extraction = await mlClient.extractLandmarks(
    imageBuffer,
    filename,
    mimetype
  );

  if (!validateFeatureVector(extraction.features)) {
    throw new AppError(
      422,
      `Extracted sample did not match the required ${EXPECTED_FEATURE_COUNT}-feature format`,
      "INVALID_FEATURE_FORMAT"
    );
  }

  const sampleKey = crypto.randomUUID();

  await mlClient.saveSampleToStore({
    sampleKey,
    label: gesture.label,
    features: extraction.features,
  });

  try {
    const sample = await prisma.datasetSample.create({
      data: {
        sampleKey,
        gestureId: gesture.id,
        source: "ADMIN_WEBCAM",
        featureCount: EXPECTED_FEATURE_COUNT,
        scaleNorm:
          typeof extraction.scale_norm === "number"
            ? extraction.scale_norm
            : null,
        isValid: true,
        notes: notes ? notes.trim() : null,
        collectedById: adminId,
      },
      include: {
        gesture: {
          select: { id: true, label: true, displayName: true },
        },
      },
    });

    const totalForGesture = await prisma.datasetSample.count({
      where: { gestureId: gesture.id, isValid: true },
    });

    return {
      sample,
      gestureValidCount: totalForGesture,
      featureCount: extraction.features.length,
    };
  } catch (err) {
    // Keep persistent store consistent if DB write fails
    await mlClient.deleteSampleFromStore(sampleKey).catch(() => {});
    throw err;
  }
}

async function updateSampleValidity(sampleId, isValid) {
  const existing = await prisma.datasetSample.findUnique({
    where: { id: sampleId },
  });
  if (!existing) {
    throw new AppError(404, "Dataset sample not found", "SAMPLE_NOT_FOUND");
  }

  return prisma.datasetSample.update({
    where: { id: sampleId },
    data: { isValid },
    include: {
      gesture: {
        select: { id: true, label: true, displayName: true },
      },
    },
  });
}

async function deleteSample(sampleId) {
  const existing = await prisma.datasetSample.findUnique({
    where: { id: sampleId },
  });
  if (!existing) {
    throw new AppError(404, "Dataset sample not found", "SAMPLE_NOT_FOUND");
  }

  await mlClient.deleteSampleFromStore(existing.sampleKey);
  await prisma.datasetSample.delete({ where: { id: sampleId } });

  return { deletedId: sampleId, sampleKey: existing.sampleKey };
}

module.exports = {
  getDatasetSummary,
  listSamples,
  collectWebcamSample,
  updateSampleValidity,
  deleteSample,
};
