const gestureService = require("../services/gestureService");
const asyncHandler = require("../utils/asyncHandler");

const listGestures = asyncHandler(async (req, res) => {
  const includeDisabled = req.query.includeDisabled !== "false";
  const gestures = await gestureService.listGestures({ includeDisabled });
  res.status(200).json({ success: true, data: { gestures } });
});

const createGesture = asyncHandler(async (req, res) => {
  const gesture = await gestureService.createGesture(req.body);
  res.status(201).json({ success: true, data: { gesture } });
});

const updateGesture = asyncHandler(async (req, res) => {
  const gesture = await gestureService.updateGesture(req.params.id, req.body);
  res.status(200).json({ success: true, data: { gesture } });
});

const deleteGesture = asyncHandler(async (req, res) => {
  const result = await gestureService.deleteGesture(req.params.id);
  res.status(200).json({ success: true, data: result });
});

module.exports = {
  listGestures,
  createGesture,
  updateGesture,
  deleteGesture,
};
