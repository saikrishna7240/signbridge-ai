const datasetService = require("../services/datasetService");
const AppError = require("../utils/AppError");
const asyncHandler = require("../utils/asyncHandler");

const getSummary = asyncHandler(async (_req, res) => {
  const summary = await datasetService.getDatasetSummary();
  res.status(200).json({ success: true, data: summary });
});

const listSamples = asyncHandler(async (req, res) => {
  const { gestureId, isValid, page, limit } = req.query;
  const parsedIsValid =
    isValid === "true" ? true : isValid === "false" ? false : undefined;

  const data = await datasetService.listSamples({
    gestureId: gestureId || undefined,
    isValid: parsedIsValid,
    page: page ? Number(page) : 1,
    limit: limit ? Number(limit) : 25,
  });

  res.status(200).json({ success: true, data });
});

const collectSample = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError(400, "Webcam frame image is required", "MISSING_FILE");
  }

  const { gestureId, notes } = req.body;
  if (!gestureId) {
    throw new AppError(400, "gestureId is required", "MISSING_GESTURE_ID");
  }

  const result = await datasetService.collectWebcamSample({
    gestureId,
    imageBuffer: req.file.buffer,
    filename: req.file.originalname,
    mimetype: req.file.mimetype,
    adminId: req.user.id,
    notes,
  });

  res.status(201).json({ success: true, data: result });
});

const updateSampleValidity = asyncHandler(async (req, res) => {
  const sample = await datasetService.updateSampleValidity(
    req.params.id,
    req.body.isValid
  );
  res.status(200).json({ success: true, data: { sample } });
});

const deleteSample = asyncHandler(async (req, res) => {
  const result = await datasetService.deleteSample(req.params.id);
  res.status(200).json({ success: true, data: result });
});

module.exports = {
  getSummary,
  listSamples,
  collectSample,
  updateSampleValidity,
  deleteSample,
};
