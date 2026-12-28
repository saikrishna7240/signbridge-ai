const mlClient = require("../services/mlClient");
const historyService = require("../services/historyService");
const gestureService = require("../services/gestureService");
const modelService = require("../services/modelService");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");

const getAvailableSigns = asyncHandler(async (_req, res) => {
  const activeModel = await modelService.getActiveModel().catch(() => null);
  if (activeModel && Array.isArray(activeModel.labels)) {
    return res.status(200).json({
      success: true,
      signs: activeModel.labels,
      modelVersion: activeModel.version,
    });
  }

  try {
    const mlHealth = await mlClient.checkHealth();
    if (Array.isArray(mlHealth.labels) && mlHealth.labels.length > 0) {
      return res.status(200).json({
        success: true,
        signs: mlHealth.labels,
        modelVersion: mlHealth.active_version || null,
      });
    }
  } catch {
    // Fall back to database gesture list if ML service is unreachable
  }

  const gestures = await gestureService.listGestures({ includeDisabled: false });
  return res.status(200).json({
    success: true,
    signs: gestures.map((g) => g.label),
    modelVersion: null,
  });
});

const predictSign = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError(400, "Image file is required", "MISSING_FILE");
  }

  const mlResult = await mlClient.predictImage(
    req.file.buffer,
    req.file.originalname,
    req.file.mimetype
  );

  const activeModel = await modelService.getActiveModel().catch(() => null);
  const modelVersion = mlResult.model_version || activeModel?.version || null;

  let historySaved = true;
  try {
    await historyService.recordPrediction({
      userId: req.user?.id || null,
      sign: mlResult.sign,
      confidence: mlResult.confidence,
      modelVersion,
    });
  } catch {
    historySaved = false;
  }

  res.status(200).json({
    success: true,
    sign: mlResult.sign,
    confidence: mlResult.confidence,
    modelVersion,
    historySaved,
    timestamp: mlResult.timestamp || new Date().toISOString(),
  });
});

module.exports = {
  getAvailableSigns,
  predictSign,
};
