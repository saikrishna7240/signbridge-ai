const trainingService = require("../services/trainingService");
const asyncHandler = require("../utils/asyncHandler");

const startTraining = asyncHandler(async (req, res) => {
  const { nEstimators, testSize } = req.body || {};
  const result = await trainingService.startTraining({
    adminId: req.user.id,
    nEstimators,
    testSize,
  });

  res.status(202).json({
    success: true,
    message: "Model training job started in background",
    data: result,
  });
});

const listJobs = asyncHandler(async (req, res) => {
  const limit = req.query.limit ? Number(req.query.limit) : 30;
  const jobs = await trainingService.listTrainingJobs(limit);
  res.status(200).json({ success: true, data: { jobs } });
});

const getJob = asyncHandler(async (req, res) => {
  const job = await trainingService.getTrainingJob(req.params.id);
  res.status(200).json({ success: true, data: { job } });
});

module.exports = {
  startTraining,
  listJobs,
  getJob,
};
