const prisma = require("../config/prisma");
const mlClient = require("../services/mlClient");
const asyncHandler = require("../utils/asyncHandler");

const getHealth = asyncHandler(async (_req, res) => {
  let dbStatus = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbStatus = "unavailable";
  }

  let mlStatus = { status: "unavailable", model_loaded: false };
  try {
    mlStatus = await mlClient.checkHealth();
  } catch (err) {
    mlStatus = { status: "unavailable", model_loaded: false, detail: err.message };
  }

  const activeModel =
    dbStatus === "ok"
      ? await prisma.modelVersion.findFirst({
          where: { isActive: true },
          select: { version: true, accuracy: true, labels: true },
        })
      : null;

  const overallOk = dbStatus === "ok" && mlStatus.status === "ok";
  res.status(overallOk ? 200 : 503).json({
    success: overallOk,
    status: overallOk ? "ok" : "degraded",
    services: {
      express: "ok",
      database: dbStatus,
      mlService: mlStatus.status,
    },
    modelLoaded: Boolean(mlStatus.model_loaded),
    activeModelVersion: activeModel?.version || mlStatus.active_version || null,
    labels: mlStatus.labels || activeModel?.labels || [],
  });
});

module.exports = {
  getHealth,
};
