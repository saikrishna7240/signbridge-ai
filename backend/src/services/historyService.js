const prisma = require("../config/prisma");

async function recordPrediction({ userId, sign, confidence, modelVersion }) {
  const gesture = await prisma.gesture.findUnique({
    where: { label: sign },
    select: { id: true },
  });

  return prisma.recognitionHistory.create({
    data: {
      userId: userId || null,
      gestureId: gesture ? gesture.id : null,
      sign,
      confidence,
      modelVersion: modelVersion || null,
    },
  });
}

async function getHistory({ userId, role, limit = 50, scope = "public" }) {
  const clampedLimit = Math.max(1, Math.min(Number(limit) || 50, 200));
  const where =
    role === "ADMIN" && scope === "all"
      ? {}
      : userId
      ? { userId }
      : { userId: null };

  return prisma.recognitionHistory.findMany({
    where,
    take: clampedLimit,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      sign: true,
      confidence: true,
      modelVersion: true,
      createdAt: true,
    },
  });
}

async function clearHistory({ userId }) {
  const where = userId ? { userId } : { userId: null };
  const result = await prisma.recognitionHistory.deleteMany({ where });
  return { deletedCount: result.count };
}

module.exports = {
  recordPrediction,
  getHistory,
  clearHistory,
};
