const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");

function normalizeGestureLabel(rawLabel) {
  return rawLabel
    .trim()
    .replace(/\s+/g, "_");
}

async function listGestures({ includeDisabled = true } = {}) {
  const where = includeDisabled ? {} : { isEnabled: true };
  const gestures = await prisma.gesture.findMany({
    where,
    orderBy: [{ isCore: "desc" }, { label: "asc" }],
    include: {
      _count: {
        select: { samples: true },
      },
    },
  });

  const validCounts = await prisma.datasetSample.groupBy({
    by: ["gestureId"],
    where: { isValid: true },
    _count: { _all: true },
  });

  const validCountMap = new Map(
    validCounts.map((row) => [row.gestureId, row._count._all])
  );

  return gestures.map((gesture) => ({
    id: gesture.id,
    label: gesture.label,
    displayName: gesture.displayName,
    description: gesture.description,
    isEnabled: gesture.isEnabled,
    isCore: gesture.isCore,
    totalSamples: gesture._count.samples,
    validSamples: validCountMap.get(gesture.id) || 0,
    invalidSamples:
      gesture._count.samples - (validCountMap.get(gesture.id) || 0),
    createdAt: gesture.createdAt,
    updatedAt: gesture.updatedAt,
  }));
}

async function createGesture({ label, displayName, description }) {
  const normalizedLabel = normalizeGestureLabel(label);
  if (!normalizedLabel || !/^[A-Za-z0-9_]+$/.test(normalizedLabel)) {
    throw new AppError(
      400,
      "Gesture label may only contain letters, numbers, and underscores",
      "INVALID_LABEL"
    );
  }

  const existing = await prisma.gesture.findFirst({
    where: {
      label: { equals: normalizedLabel, mode: "insensitive" },
    },
  });

  if (existing) {
    throw new AppError(
      409,
      `Gesture label '${existing.label}' already exists`,
      "GESTURE_EXISTS"
    );
  }

  return prisma.gesture.create({
    data: {
      label: normalizedLabel,
      displayName: displayName.trim(),
      description: description ? description.trim() : null,
      isEnabled: true,
      isCore: false,
    },
  });
}

async function updateGesture(id, { displayName, description, isEnabled }) {
  const gesture = await prisma.gesture.findUnique({ where: { id } });
  if (!gesture) {
    throw new AppError(404, "Gesture not found", "GESTURE_NOT_FOUND");
  }

  if (typeof isEnabled === "boolean" && !isEnabled && gesture.isEnabled) {
    const enabledCount = await prisma.gesture.count({
      where: { isEnabled: true },
    });
    if (enabledCount <= 2) {
      throw new AppError(
        400,
        "At least two gestures must remain enabled for classification",
        "MIN_GESTURES_REQUIRED"
      );
    }
  }

  return prisma.gesture.update({
    where: { id },
    data: {
      ...(displayName !== undefined ? { displayName: displayName.trim() } : {}),
      ...(description !== undefined
        ? { description: description ? description.trim() : null }
        : {}),
      ...(typeof isEnabled === "boolean" ? { isEnabled } : {}),
    },
  });
}

async function deleteGesture(id) {
  const gesture = await prisma.gesture.findUnique({
    where: { id },
    include: {
      _count: { select: { samples: true } },
    },
  });

  if (!gesture) {
    throw new AppError(404, "Gesture not found", "GESTURE_NOT_FOUND");
  }

  if (gesture.isCore) {
    throw new AppError(
      409,
      `Core gesture '${gesture.label}' cannot be deleted. Disable it instead if needed.`,
      "CORE_GESTURE_PROTECTED"
    );
  }

  const activeModel = await prisma.modelVersion.findFirst({
    where: { isActive: true },
  });

  if (
    activeModel &&
    Array.isArray(activeModel.labels) &&
    activeModel.labels.includes(gesture.label)
  ) {
    throw new AppError(
      409,
      `Gesture '${gesture.label}' is used by active model ${activeModel.version}. Retrain and activate a new model before deleting it.`,
      "GESTURE_IN_ACTIVE_MODEL"
    );
  }

  if (gesture._count.samples > 0) {
    throw new AppError(
      409,
      `Gesture '${gesture.label}' has ${gesture._count.samples} dataset sample(s). Remove its samples before deleting.`,
      "GESTURE_HAS_SAMPLES"
    );
  }

  await prisma.gesture.delete({ where: { id } });
  return { deletedId: id, label: gesture.label };
}

module.exports = {
  normalizeGestureLabel,
  listGestures,
  createGesture,
  updateGesture,
  deleteGesture,
};
