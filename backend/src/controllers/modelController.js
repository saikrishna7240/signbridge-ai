const modelService = require("../services/modelService");
const asyncHandler = require("../utils/asyncHandler");

const listModels = asyncHandler(async (_req, res) => {
  const models = await modelService.listModels();
  res.status(200).json({ success: true, data: { models } });
});

const getModel = asyncHandler(async (req, res) => {
  const model = await modelService.getModelById(req.params.id);
  res.status(200).json({ success: true, data: { model } });
});

const activateModel = asyncHandler(async (req, res) => {
  const model = await modelService.activateModel(req.params.id, req.user.id);
  res.status(200).json({
    success: true,
    message: `Model ${model.version} is now active`,
    data: { model },
  });
});

module.exports = {
  listModels,
  getModel,
  activateModel,
};
