const prisma = require("../config/prisma");
const gestureService = require("./gestureService");

async function getOverviewStats() {
  const [
    totalUsers,
    totalAdmins,
    gestures,
    activeModel,
    latestModel,
    lastTrainingJob,
    totalRecognitions,
  ] = await Promise.all([
    prisma.user.count({ where: { role: "USER" } }),
    prisma.user.count({ where: { role: "ADMIN" } }),
    gestureService.listGestures({ includeDisabled: true }),
    prisma.modelVersion.findFirst({ where: { isActive: true } }),
    prisma.modelVersion.findFirst({ orderBy: { createdAt: "desc" } }),
    prisma.trainingJob.findFirst({
      orderBy: { startedAt: "desc" },
      include: {
        triggeredBy: { select: { id: true, name: true } },
      },
    }),
    prisma.recognitionHistory.count(),
  ]);

  const totalTrainingSamples = gestures.reduce(
    (sum, g) => sum + g.validSamples,
    0
  );

  return {
    totalUsers,
    totalAdmins,
    availableGestures: gestures.filter((g) => g.isEnabled).length,
    totalGestures: gestures.length,
    totalTrainingSamples,
    totalRecognitions,
    samplesPerGesture: gestures.map((g) => ({
      id: g.id,
      label: g.label,
      displayName: g.displayName,
      isEnabled: g.isEnabled,
      validSamples: g.validSamples,
      invalidSamples: g.invalidSamples,
    })),
    activeModel,
    latestModel,
    lastTrainingJob,
  };
}

module.exports = {
  getOverviewStats,
};
