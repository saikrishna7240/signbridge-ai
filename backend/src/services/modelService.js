const prisma = require("../config/prisma");
const mlClient = require("./mlClient");
const AppError = require("../utils/AppError");

async function listModels() {
  return prisma.modelVersion.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      activatedBy: {
        select: { id: true, name: true, email: true },
      },
      trainingJob: {
        select: {
          id: true,
          status: true,
          startedAt: true,
          completedAt: true,
          parameters: true,
        },
      },
    },
  });
}

async function getModelById(id) {
  const model = await prisma.modelVersion.findUnique({
    where: { id },
    include: {
      activatedBy: {
        select: { id: true, name: true, email: true },
      },
      trainingJob: true,
    },
  });

  if (!model) {
    throw new AppError(404, "Model version not found", "MODEL_NOT_FOUND");
  }
  return model;
}

async function getActiveModel() {
  return prisma.modelVersion.findFirst({
    where: { isActive: true },
  });
}

async function activateModel(id, adminId) {
  const target = await prisma.modelVersion.findUnique({ where: { id } });
  if (!target) {
    throw new AppError(404, "Model version not found", "MODEL_NOT_FOUND");
  }

  // Ask Python ML service to validate, load, and switch to this model BEFORE updating DB
  await mlClient.activateModelVersion({
    version: target.version,
    artifactPath: target.artifactPath,
    labelsPath: target.labelsPath,
  });

  const activated = await prisma.$transaction(async (tx) => {
    await tx.modelVersion.updateMany({
      where: { isActive: true },
      data: { isActive: false },
    });

    return tx.modelVersion.update({
      where: { id: target.id },
      data: {
        isActive: true,
        activatedById: adminId,
        activatedAt: new Date(),
      },
      include: {
        activatedBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });
  });

  return activated;
}

module.exports = {
  listModels,
  getModelById,
  getActiveModel,
  activateModel,
};
